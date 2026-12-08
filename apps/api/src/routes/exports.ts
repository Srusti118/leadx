import { Router, type NextFunction, type Request, type Response } from 'express'
import { createExportJobSchema } from '@leadx/shared'
import { requireParam } from '@/lib/params.js'
import { prisma } from '@/lib/prisma.js'
import { requireAuth } from '@/middleware/auth.js'
import { AppError } from '@/middleware/errorHandler.js'
import { exportRateLimiter } from '@/middleware/rateLimit.js'
import { processExportJob } from '@/services/exportWorker.js'

interface SandboxWebhookReceipt {
  id: string
  receivedAt: string
  signatureHeader: string
  eventHeader: string
  payload: unknown
}

const sandboxReceipts: SandboxWebhookReceipt[] = []

export const exportsRouter = Router()

// Public local/staging webhook test receiver so teams can test signed webhook exports immediately
exportsRouter.post('/webhook-sandbox', (req: Request, res: Response): void => {
  const receipt: SandboxWebhookReceipt = {
    id: `rcpt_${Date.now()}`,
    receivedAt: new Date().toISOString(),
    signatureHeader: String(req.headers['x-leadx-signature'] ?? ''),
    eventHeader: String(req.headers['x-leadx-event'] ?? ''),
    payload: req.body,
  }
  sandboxReceipts.unshift(receipt)
  if (sandboxReceipts.length > 20) {
    sandboxReceipts.pop()
  }
  res.status(200).json({ received: true, receiptId: receipt.id })
})

exportsRouter.use(requireAuth)

exportsRouter.get('/webhook-sandbox', (_req: Request, res: Response): void => {
  res.json({ items: sandboxReceipts })
})

exportsRouter.get(
  '/',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const jobs = await prisma.exportJob.findMany({
        where: { userId },
        select: {
          id: true,
          campaignId: true,
          format: true,
          status: true,
          webhookUrl: true,
          minConfidence: true,
          allowedStatuses: true,
          columns: true,
          batchSize: true,
          rateLimitPerSecond: true,
          totalRecords: true,
          processedRecords: true,
          fileName: true,
          errorMessage: true,
          startedAt: true,
          completedAt: true,
          createdAt: true,
          campaign: {
            select: { name: true },
          },
          deliveries: {
            orderBy: { batchNumber: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      })

      res.json({ items: jobs })
    } catch (error) {
      next(error)
    }
  },
)

exportsRouter.post(
  '/',
  exportRateLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const input = createExportJobSchema.parse(req.body)

      let campaignWebhookUrl = ''
      if (input.campaignId) {
        const campaign = await prisma.campaign.findFirst({
          where: { id: input.campaignId, userId },
        })
        if (!campaign) {
          throw new AppError(404, 'Selected campaign not found', 'CAMPAIGN_NOT_FOUND')
        }
        campaignWebhookUrl = campaign.webhookUrl
      }

      const resolvedWebhookUrl = input.webhookUrl || campaignWebhookUrl
      if (input.format === 'WEBHOOK' && !resolvedWebhookUrl) {
        throw new AppError(
          400,
          'Provide a webhook URL or configure one on the selected campaign',
          'MISSING_WEBHOOK_URL',
        )
      }

      const job = await prisma.exportJob.create({
        data: {
          userId,
          campaignId: input.campaignId || null,
          format: input.format,
          status: 'QUEUED',
          webhookUrl: resolvedWebhookUrl,
          minConfidence: input.minConfidence,
          allowedStatuses: input.allowedStatuses,
          columns: input.columns,
          batchSize: input.batchSize,
          rateLimitPerSecond: input.rateLimitPerSecond,
        },
      })

      void processExportJob(job.id)

      res.status(202).json(job)
    } catch (error) {
      next(error)
    }
  },
)

exportsRouter.get(
  '/:id/download',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const job = await prisma.exportJob.findFirst({
        where: { id, userId },
      })

      if (!job) {
        throw new AppError(404, 'Export job not found', 'EXPORT_NOT_FOUND')
      }
      if (job.format !== 'CSV' || !job.csvContent) {
        throw new AppError(400, 'CSV file is not ready or job is not CSV format', 'CSV_UNAVAILABLE')
      }

      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${job.fileName ?? `leadx-export-${job.id}.csv`}"`,
      )
      res.send(job.csvContent)
    } catch (error) {
      next(error)
    }
  },
)
