import { Router, type NextFunction, type Request, type Response } from 'express'
import type { Prisma } from '@prisma/client'
import {
  bulkVerifySchema,
  createLeadSchema,
  leadFilterSchema,
  quickFindSchema,
  verifyEmailInputSchema,
  type QuickFindIntent,
} from '@leadx/shared'
import { requireParam } from '@/lib/params.js'
import { prisma } from '@/lib/prisma.js'
import { requireAuth } from '@/middleware/auth.js'
import { AppError } from '@/middleware/errorHandler.js'
import { pipelineRateLimiter } from '@/middleware/rateLimit.js'
import { normalizeEmail, verifyEmailAddress } from '@/services/emailVerification.js'
import { crawlAndParseDomain } from '@/services/domainParser.js'
import { executeSearchDork } from '@/services/dorkSearch.js'

export const leadsRouter = Router()

leadsRouter.use(requireAuth)

leadsRouter.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id
    const query = leadFilterSchema.parse(req.query)

    const where: Prisma.LeadWhereInput = {
      userId,
      ...(query.industry ? { industry: query.industry } : {}),
      ...(query.location ? { location: { contains: query.location, mode: 'insensitive' } } : {}),
      ...(query.companySize ? { companySize: query.companySize } : {}),
      ...(query.jobRole ? { jobTitle: { contains: query.jobRole, mode: 'insensitive' } } : {}),
      ...(query.verificationStatus ? { verificationStatus: query.verificationStatus } : {}),
      ...(query.minConfidence !== undefined
        ? { confidenceScore: { gte: query.minConfidence } }
        : {}),
      ...(query.pipelineRunId ? { pipelineRunId: query.pipelineRunId } : {}),
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { companyName: { contains: query.search, mode: 'insensitive' } },
              { companyDomain: { contains: query.search, mode: 'insensitive' } },
              { jobTitle: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const skip = (query.page - 1) * query.pageSize
    const orderBy: Prisma.LeadOrderByWithRelationInput = {
      [query.sortBy]: query.sortOrder,
    }

    const [items, total, statusGroups, industryGroups, companySizes, statsAgg] =
      await Promise.all([
        prisma.lead.findMany({
          where,
          include: {
            company: {
              select: {
                id: true,
                name: true,
                domain: true,
                websiteUrl: true,
                description: true,
                techStack: true,
                mxProvider: true,
                hasSpf: true,
                hasDmarc: true,
                logoUrl: true,
              },
            },
          },
          orderBy,
          skip,
          take: query.pageSize,
        }),
        prisma.lead.count({ where }),
        prisma.lead.groupBy({
          by: ['verificationStatus'],
          where: { userId },
          _count: { _all: true },
        }),
        prisma.lead.groupBy({
          by: ['industry'],
          where: { userId },
          _count: { _all: true },
          orderBy: { _count: { industry: 'desc' } },
          take: 15,
        }),
        prisma.lead.groupBy({
          by: ['companySize'],
          where: { userId },
          _count: { _all: true },
        }),
        prisma.lead.aggregate({
          where: { userId },
          _avg: { confidenceScore: true },
          _count: { _all: true },
        }),
      ])

    res.json({
      items,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      },
      summary: {
        totalLeads: statsAgg._count._all,
        averageConfidence: Math.round(statsAgg._avg.confidenceScore ?? 0),
        byStatus: statusGroups.reduce<Record<string, number>>((acc, item) => {
          acc[item.verificationStatus] = item._count._all
          return acc
        }, {}),
        industries: industryGroups
          .map((item) => ({ value: item.industry, count: item._count._all }))
          .filter((item) => Boolean(item.value)),
        companySizes: companySizes
          .map((item) => ({ value: item.companySize, count: item._count._all }))
          .filter((item) => Boolean(item.value)),
      },
    })
  } catch (error) {
    next(error)
  }
})

leadsRouter.post(
  '/quick-find',
  pipelineRateLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const input = quickFindSchema.parse(req.body)
      const rawTarget = input.companyOrDomain.trim()

      const resolveDomain = async (): Promise<string> => {
        const cleaned = rawTarget
          .replace(/^https?:\/\//i, '')
          .replace(/^www\./i, '')
          .replace(/\/.*$/, '')
        if (!cleaned.includes(' ') && cleaned.includes('.')) {
          return cleaned.toLowerCase()
        }

        const intentTerms: Record<QuickFindIntent, string> = {
          HR_AND_CAREERS: 'careers contact HR',
          PHONES_AND_DESK: 'contact phone number',
          LEADERSHIP: 'about team leadership',
          ALL_CONTACTS: 'contact us',
        }
        const searchRes = await executeSearchDork(
          `"${rawTarget}" ${intentTerms[input.intent]} ${input.location}`.trim(),
        )
        const firstDomain = searchRes.domains[0]
        if (firstDomain) return firstDomain

        const slug = rawTarget.toLowerCase().replace(/[^a-z0-9]/g, '')
        return `${slug}.com`
      }

      const targetDomain = await resolveDomain()
      const parsed = await crawlAndParseDomain(targetDomain, {
        maxPages: 5,
        intent: input.intent,
        fallbackLocation: input.location,
        fallbackJobRole:
          input.intent === 'HR_AND_CAREERS'
            ? 'HR & Recruiting'
            : input.intent === 'LEADERSHIP'
              ? 'Leadership'
              : '',
      })

      const company = await prisma.company.upsert({
        where: {
          userId_domain: {
            userId,
            domain: parsed.domain,
          },
        },
        update: {
          name: parsed.companyName,
          description: parsed.description,
          industry: parsed.industry,
          location: parsed.location || input.location,
          techStack: parsed.techStack,
          linkedinUrl: parsed.linkedinUrl,
          twitterUrl: parsed.twitterUrl,
          githubUrl: parsed.githubUrl,
          logoUrl: parsed.logoUrl,
          enrichedAt: new Date(),
        },
        create: {
          userId,
          name: parsed.companyName,
          domain: parsed.domain,
          websiteUrl: parsed.websiteUrl,
          industry: parsed.industry,
          location: parsed.location || input.location,
          companySize: parsed.companySize,
          description: parsed.description,
          techStack: parsed.techStack,
          linkedinUrl: parsed.linkedinUrl,
          twitterUrl: parsed.twitterUrl,
          githubUrl: parsed.githubUrl,
          logoUrl: parsed.logoUrl,
          enrichedAt: new Date(),
        },
      })

      const savedLeads = []
      for (const contact of parsed.contacts) {
        const verification = await verifyEmailAddress(contact.email)
        const normalized = normalizeEmail(contact.email)

        await prisma.company.update({
          where: { id: company.id },
          data: {
            mxProvider: verification.breakdown.mailProvider,
            hasSpf: verification.breakdown.hasSpf,
            hasDmarc: verification.breakdown.hasDmarc,
          },
        })

        const lead = await prisma.lead.upsert({
          where: {
            userId_normalizedEmail: {
              userId,
              normalizedEmail: normalized,
            },
          },
          update: {
            phone: contact.phone || undefined,
            jobTitle: contact.jobTitle || undefined,
            sourceUrl: contact.sourceUrl,
            verificationStatus: verification.verificationStatus,
            confidenceScore: verification.confidenceScore,
            verificationBreakdown: JSON.parse(JSON.stringify(verification.breakdown)),
            verifiedAt: new Date(),
          },
          create: {
            userId,
            companyId: company.id,
            fullName: contact.fullName,
            email: contact.email,
            normalizedEmail: normalized,
            jobTitle: contact.jobTitle,
            companyName: parsed.companyName,
            companyDomain: parsed.domain,
            industry: parsed.industry,
            location: parsed.location || input.location,
            companySize: parsed.companySize,
            phone: contact.phone,
            linkedinUrl: contact.linkedinUrl,
            sourceUrl: contact.sourceUrl,
            dorkQuery: `quick-find:${input.intent}:${rawTarget}`,
            verificationStatus: verification.verificationStatus,
            confidenceScore: verification.confidenceScore,
            verificationBreakdown: JSON.parse(JSON.stringify(verification.breakdown)),
            verifiedAt: new Date(),
          },
          include: { company: true },
        })
        savedLeads.push(lead)
      }

      const workspaceDomainLeads = await prisma.lead.findMany({
        where: {
          userId,
          companyDomain: parsed.domain,
        },
        include: { company: true },
        orderBy: { createdAt: 'desc' },
      })

      const mergedLeadsMap = new Map(savedLeads.map((item) => [item.id, item]))
      for (const existing of workspaceDomainLeads) {
        if (!mergedLeadsMap.has(existing.id)) {
          mergedLeadsMap.set(existing.id, existing)
        }
      }
      const mergedLeads = Array.from(mergedLeadsMap.values())

      const mergedPhones = [...parsed.phones]
      for (const lead of mergedLeads) {
        if (
          lead.phone &&
          !mergedPhones.some(
            (item) => item.number.replace(/\D/g, '') === lead.phone.replace(/\D/g, ''),
          )
        ) {
          mergedPhones.push({
            number: lead.phone,
            label: lead.jobTitle || 'Saved Contact',
            sourceUrl: lead.sourceUrl || parsed.websiteUrl,
          })
        }
      }

      res.json({
        company: {
          name: parsed.companyName,
          domain: parsed.domain,
          websiteUrl: parsed.websiteUrl,
          industry: parsed.industry,
          description: parsed.description,
          techStack: parsed.techStack,
          linkedinUrl: parsed.linkedinUrl,
        },
        intent: input.intent,
        pagesCrawled: parsed.pagesCrawled,
        phones: mergedPhones,
        leads: mergedLeads,
        errors: parsed.errors,
      })
    } catch (error) {
      next(error)
    }
  },
)

leadsRouter.post(
  '/verify-email',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = verifyEmailInputSchema.parse(req.body)
      const result = await verifyEmailAddress(input.email)
      res.json(result)
    } catch (error) {
      next(error)
    }
  },
)

leadsRouter.post(
  '/bulk-verify',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const input = bulkVerifySchema.parse(req.body)
      const leads = await prisma.lead.findMany({
        where: {
          userId,
          id: { in: input.leadIds },
        },
      })

      const updated = []
      for (const lead of leads) {
        const result = await verifyEmailAddress(lead.email)
        const saved = await prisma.lead.update({
          where: { id: lead.id },
          data: {
            verificationStatus: result.verificationStatus,
            confidenceScore: result.confidenceScore,
            verificationBreakdown: JSON.parse(JSON.stringify(result.breakdown)),
            verifiedAt: new Date(),
          },
        })
        updated.push(saved)
      }

      res.json({ verifiedCount: updated.length, items: updated })
    } catch (error) {
      next(error)
    }
  },
)

leadsRouter.post('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id
    const input = createLeadSchema.parse(req.body)
    const normalized = normalizeEmail(input.email)
    const domain = input.companyDomain.toLowerCase()

    const duplicate = await prisma.lead.findUnique({
      where: {
        userId_normalizedEmail: {
          userId,
          normalizedEmail: normalized,
        },
      },
    })

    if (duplicate) {
      throw new AppError(
        409,
        `A lead with email ${normalized} already exists in your workspace`,
        'DUPLICATE_LEAD',
      )
    }

    const verification = await verifyEmailAddress(input.email)

    const company = await prisma.company.upsert({
      where: {
        userId_domain: {
          userId,
          domain,
        },
      },
      update: {
        name: input.companyName,
        industry: input.industry,
        location: input.location,
        companySize: input.companySize,
        mxProvider: verification.breakdown.mailProvider,
        hasSpf: verification.breakdown.hasSpf,
        hasDmarc: verification.breakdown.hasDmarc,
      },
      create: {
        userId,
        name: input.companyName,
        domain,
        websiteUrl: `https://${domain}`,
        industry: input.industry,
        location: input.location,
        companySize: input.companySize,
        logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
        mxProvider: verification.breakdown.mailProvider,
        hasSpf: verification.breakdown.hasSpf,
        hasDmarc: verification.breakdown.hasDmarc,
      },
    })

    const lead = await prisma.lead.create({
      data: {
        userId,
        companyId: company.id,
        fullName: input.fullName,
        email: input.email,
        normalizedEmail: normalized,
        jobTitle: input.jobTitle,
        companyName: input.companyName,
        companyDomain: domain,
        industry: input.industry,
        location: input.location,
        companySize: input.companySize,
        linkedinUrl: input.linkedinUrl ?? '',
        sourceUrl: input.sourceUrl || `https://${domain}`,
        phone: input.phone,
        notes: input.notes,
        verificationStatus: verification.verificationStatus,
        confidenceScore: verification.confidenceScore,
        verificationBreakdown: JSON.parse(JSON.stringify(verification.breakdown)),
        verifiedAt: new Date(),
      },
      include: { company: true },
    })

    res.status(201).json(lead)
  } catch (error) {
    next(error)
  }
})

leadsRouter.post(
  '/:id/verify',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const lead = await prisma.lead.findFirst({
        where: { id, userId },
      })
      if (!lead) {
        throw new AppError(404, 'Lead not found', 'LEAD_NOT_FOUND')
      }

      const verification = await verifyEmailAddress(lead.email)
      const [updated] = await Promise.all([
        prisma.lead.update({
          where: { id: lead.id },
          data: {
            verificationStatus: verification.verificationStatus,
            confidenceScore: verification.confidenceScore,
            verificationBreakdown: JSON.parse(JSON.stringify(verification.breakdown)),
            verifiedAt: new Date(),
          },
          include: { company: true },
        }),
        prisma.company.update({
          where: { id: lead.companyId },
          data: {
            mxProvider: verification.breakdown.mailProvider,
            hasSpf: verification.breakdown.hasSpf,
            hasDmarc: verification.breakdown.hasDmarc,
          },
        }),
      ])

      res.json(updated)
    } catch (error) {
      next(error)
    }
  },
)

leadsRouter.post(
  '/:id/enrich',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const lead = await prisma.lead.findFirst({
        where: { id, userId },
      })
      if (!lead) {
        throw new AppError(404, 'Lead not found', 'LEAD_NOT_FOUND')
      }

      const parsed = await crawlAndParseDomain(lead.companyDomain, {
        maxPages: 2,
        fallbackIndustry: lead.industry,
        fallbackLocation: lead.location,
        fallbackJobRole: lead.jobTitle,
      })

      await prisma.company.update({
        where: { id: lead.companyId },
        data: {
          name: parsed.companyName || lead.companyName,
          description: parsed.description,
          industry: parsed.industry,
          techStack: parsed.techStack,
          linkedinUrl: parsed.linkedinUrl,
          twitterUrl: parsed.twitterUrl,
          githubUrl: parsed.githubUrl,
          enrichedAt: new Date(),
        },
      })

      const refreshed = await prisma.lead.findUnique({
        where: { id: lead.id },
        include: { company: true },
      })

      res.json({
        lead: refreshed,
        pagesCrawled: parsed.pagesCrawled,
        errors: parsed.errors,
      })
    } catch (error) {
      next(error)
    }
  },
)

leadsRouter.delete(
  '/:id',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const existing = await prisma.lead.findFirst({
        where: { id, userId },
      })
      if (!existing) {
        throw new AppError(404, 'Lead not found', 'LEAD_NOT_FOUND')
      }

      await prisma.lead.delete({ where: { id: existing.id } })
      res.status(204).send()
    } catch (error) {
      next(error)
    }
  },
)
