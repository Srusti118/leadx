import crypto from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { env } from '@/lib/env.js'
import { prisma } from '@/lib/prisma.js'
import { logger } from '@/lib/logger.js'
import { validateOutboundUrl } from '@/services/ssrfGuard.js'

const sleep = async (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const escapeCsvField = (rawValue: unknown): string => {
  const stringValue = String(rawValue ?? '')
  // Prevent spreadsheet formula injection
  const safeValue = /^[=+\-@\t\r]/.test(stringValue) ? `'${stringValue}` : stringValue
  if (/[",\n\r]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`
  }
  return safeValue
}

interface ExportLeadRecord {
  id: string
  fullName: string
  email: string
  jobTitle: string
  companyName: string
  companyDomain: string
  industry: string
  location: string
  companySize: string
  verificationStatus: string
  confidenceScore: number
  linkedinUrl: string
  sourceUrl: string
  company: {
    mxProvider: string | null
  }
}

const getColumnValue = (lead: ExportLeadRecord, column: string): unknown => {
  switch (column) {
    case 'fullName':
      return lead.fullName
    case 'email':
      return lead.email
    case 'jobTitle':
      return lead.jobTitle
    case 'companyName':
      return lead.companyName
    case 'companyDomain':
      return lead.companyDomain
    case 'industry':
      return lead.industry
    case 'location':
      return lead.location
    case 'companySize':
      return lead.companySize
    case 'verificationStatus':
      return lead.verificationStatus
    case 'confidenceScore':
      return lead.confidenceScore
    case 'mxProvider':
      return lead.company.mxProvider ?? ''
    case 'linkedinUrl':
      return lead.linkedinUrl
    case 'sourceUrl':
      return lead.sourceUrl
    default:
      return ''
  }
}

export const buildCsvFromLeads = (
  leads: ExportLeadRecord[],
  columns: string[],
): string => {
  const header = columns.map(escapeCsvField).join(',')
  const rows = leads.map((lead) =>
    columns.map((col) => escapeCsvField(getColumnValue(lead, col))).join(','),
  )
  return [header, ...rows].join('\r\n')
}

export const signWebhookPayload = (payload: string, secret: string): string =>
  crypto.createHmac('sha256', secret).update(payload).digest('hex')

export const processExportJob = async (exportJobId: string): Promise<void> => {
  const job = await prisma.exportJob.findUnique({
    where: { id: exportJobId },
    include: { campaign: true },
  })

  if (!job) return

  try {
    await prisma.exportJob.update({
      where: { id: exportJobId },
      data: {
        status: 'PROCESSING',
        startedAt: new Date(),
      },
    })

    const whereClause: Prisma.LeadWhereInput = {
      userId: job.userId,
      confidenceScore: { gte: job.minConfidence },
      verificationStatus: { in: job.allowedStatuses },
      ...(job.campaignId
        ? {
            campaignLeads: {
              some: { campaignId: job.campaignId },
            },
          }
        : {}),
    }

    const leads = await prisma.lead.findMany({
      where: whereClause,
      include: {
        company: {
          select: { mxProvider: true },
        },
      },
      orderBy: [{ confidenceScore: 'desc' }, { createdAt: 'desc' }],
    })

    await prisma.exportJob.update({
      where: { id: exportJobId },
      data: { totalRecords: leads.length },
    })

    if (job.format === 'CSV') {
      const columns =
        job.columns.length > 0
          ? job.columns
          : [
              'fullName',
              'email',
              'jobTitle',
              'companyName',
              'companyDomain',
              'industry',
              'location',
              'verificationStatus',
              'confidenceScore',
            ]
      const csvContent = buildCsvFromLeads(leads, columns)
      const safeName = (job.campaign?.name ?? 'leadx-verified-leads')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      const fileName = `${safeName}-${exportJobId.slice(-6)}.csv`

      await prisma.exportJob.update({
        where: { id: exportJobId },
        data: {
          status: 'COMPLETED',
          processedRecords: leads.length,
          csvContent,
          fileName,
          completedAt: new Date(),
        },
      })
      return
    }

    // WEBHOOK dispatch with rate-limiting and HMAC signature
    let targetUrl = job.webhookUrl || job.campaign?.webhookUrl || ''
    if (
      env.ALLOW_LOCAL_WEBHOOKS &&
      (targetUrl.startsWith(`${env.BETTER_AUTH_URL}/api/exports/webhook-sandbox`) ||
        targetUrl.startsWith(`${env.CLIENT_URL}/api/exports/webhook-sandbox`))
    ) {
      targetUrl = `http://127.0.0.1:${env.PORT}/api/exports/webhook-sandbox`
    }
    const safety = await validateOutboundUrl(targetUrl, { allowLocalInDev: true })
    if (!safety.safe) {
      throw new Error(`Blocked webhook target URL: ${safety.reason ?? 'Invalid URL'}`)
    }

    const signingSecret =
      job.campaign?.webhookSecret ??
      crypto.createHash('sha256').update(`${job.userId}:${job.id}`).digest('hex')

    if (leads.length === 0) {
      await prisma.exportJob.update({
        where: { id: exportJobId },
        data: {
          status: 'COMPLETED',
          processedRecords: 0,
          completedAt: new Date(),
        },
      })
      return
    }

    const batchSize = Math.max(1, job.batchSize)
    const rateLimit = Math.max(1, job.rateLimitPerSecond)
    let processedRecords = 0
    let anyFailed = false

    for (let index = 0; index < leads.length; index += batchSize) {
      const batchNumber = Math.floor(index / batchSize) + 1
      const batch = leads.slice(index, index + batchSize)

      const payloadObject = {
        event: 'leadx.export.batch',
        exportJobId: job.id,
        campaignId: job.campaignId,
        campaignName: job.campaign?.name ?? null,
        batchNumber,
        timestamp: new Date().toISOString(),
        records: batch.map((lead) => ({
          id: lead.id,
          fullName: lead.fullName,
          email: lead.email,
          jobTitle: lead.jobTitle,
          companyName: lead.companyName,
          companyDomain: lead.companyDomain,
          industry: lead.industry,
          location: lead.location,
          companySize: lead.companySize,
          verificationStatus: lead.verificationStatus,
          confidenceScore: lead.confidenceScore,
          mxProvider: lead.company.mxProvider,
          linkedinUrl: lead.linkedinUrl,
          sourceUrl: lead.sourceUrl,
        })),
      }

      const payloadString = JSON.stringify(payloadObject)
      const signature = signWebhookPayload(payloadString, signingSecret)

      let attempt = 0
      let succeeded = false
      let lastStatus: number | null = null
      let lastSnippet = ''
      let lastError: string | null = null
      let latencyMs = 0

      while (attempt < 2 && !succeeded) {
        attempt += 1
        const start = Date.now()
        try {
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), 8000)

          const response = await fetch(safety.normalizedUrl, {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': 'LeadX-Webhook/1.0',
              'X-LeadX-Event': 'leadx.export.batch',
              'X-LeadX-Job-Id': job.id,
              'X-LeadX-Signature': `sha256=${signature}`,
            },
            body: payloadString,
          })

          clearTimeout(timer)
          latencyMs = Date.now() - start
          lastStatus = response.status
          lastSnippet = (await response.text()).slice(0, 300)

          if (response.ok) {
            succeeded = true
            lastError = null
          } else {
            lastError = `HTTP ${response.status}`
            if (response.status < 500) break
          }
        } catch (err) {
          latencyMs = Date.now() - start
          lastError = err instanceof Error ? err.message : 'Network error'
        }

        if (!succeeded && attempt < 2) {
          await sleep(600 * attempt)
        }
      }

      await prisma.webhookDelivery.create({
        data: {
          exportJobId: job.id,
          batchNumber,
          recordsCount: batch.length,
          targetUrl: safety.normalizedUrl,
          httpStatus: lastStatus,
          responseSnippet: lastSnippet,
          latencyMs,
          attempt,
          success: succeeded,
          errorMessage: lastError,
        },
      })

      if (!succeeded) {
        anyFailed = true
      } else {
        processedRecords += batch.length
      }

      await prisma.exportJob.update({
        where: { id: exportJobId },
        data: { processedRecords },
      })

      if (index + batchSize < leads.length) {
        const delayMs = Math.min(2000, Math.ceil((batch.length / rateLimit) * 1000))
        await sleep(delayMs)
      }
    }

    await prisma.exportJob.update({
      where: { id: exportJobId },
      data: {
        status: anyFailed && processedRecords === 0 ? 'FAILED' : 'COMPLETED',
        errorMessage: anyFailed ? 'One or more webhook batches failed delivery' : null,
        completedAt: new Date(),
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Export worker failure'
    logger.error({ err: error, exportJobId }, 'Export job failed')
    await prisma.exportJob.update({
      where: { id: exportJobId },
      data: {
        status: 'FAILED',
        errorMessage: message,
        completedAt: new Date(),
      },
    })
  }
}
