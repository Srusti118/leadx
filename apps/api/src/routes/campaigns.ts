import crypto from 'node:crypto'
import { Router, type NextFunction, type Request, type Response } from 'express'
import {
  addCampaignLeadsSchema,
  createCampaignSchema,
  updateCampaignSchema,
} from '@leadx/shared'
import { requireParam } from '@/lib/params.js'
import { prisma } from '@/lib/prisma.js'
import { requireAuth } from '@/middleware/auth.js'
import { AppError } from '@/middleware/errorHandler.js'

export const campaignsRouter = Router()

campaignsRouter.use(requireAuth)

campaignsRouter.get(
  '/',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const campaigns = await prisma.campaign.findMany({
        where: { userId },
        include: {
          leads: {
            include: {
              lead: {
                select: {
                  verificationStatus: true,
                  confidenceScore: true,
                },
              },
            },
          },
          _count: {
            select: { exportJobs: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      })

      const enriched = campaigns.map((campaign) => {
        const totalLeads = campaign.leads.length
        const verifiedLeads = campaign.leads.filter(
          (item) => item.lead.verificationStatus === 'VERIFIED',
        ).length
        const avgConfidence =
          totalLeads > 0
            ? Math.round(
                campaign.leads.reduce((sum, item) => sum + item.lead.confidenceScore, 0) /
                  totalLeads,
              )
            : 0

        return {
          id: campaign.id,
          name: campaign.name,
          description: campaign.description,
          channel: campaign.channel,
          targetIndustry: campaign.targetIndustry,
          targetRole: campaign.targetRole,
          minConfidence: campaign.minConfidence,
          allowedStatuses: campaign.allowedStatuses,
          webhookUrl: campaign.webhookUrl,
          webhookSecret: campaign.webhookSecret,
          createdAt: campaign.createdAt,
          updatedAt: campaign.updatedAt,
          metrics: {
            totalLeads,
            verifiedLeads,
            avgConfidence,
            exportJobsCount: campaign._count.exportJobs,
          },
        }
      })

      res.json({ items: enriched })
    } catch (error) {
      next(error)
    }
  },
)

campaignsRouter.get(
  '/:id',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const campaign = await prisma.campaign.findFirst({
        where: { id, userId },
        include: {
          leads: {
            include: {
              lead: {
                include: {
                  company: {
                    select: {
                      mxProvider: true,
                      techStack: true,
                    },
                  },
                },
              },
            },
            orderBy: { addedAt: 'desc' },
          },
        },
      })

      if (!campaign) {
        throw new AppError(404, 'Campaign not found', 'CAMPAIGN_NOT_FOUND')
      }

      res.json(campaign)
    } catch (error) {
      next(error)
    }
  },
)

campaignsRouter.post(
  '/',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const input = createCampaignSchema.parse(req.body)
      const webhookSecret = `whsec_${crypto.randomBytes(20).toString('hex')}`

      const campaign = await prisma.campaign.create({
        data: {
          userId,
          name: input.name,
          description: input.description,
          channel: input.channel,
          targetIndustry: input.targetIndustry,
          targetRole: input.targetRole,
          minConfidence: input.minConfidence,
          allowedStatuses: input.allowedStatuses,
          webhookUrl: input.webhookUrl ?? '',
          webhookSecret,
        },
      })

      if (input.autoPopulate) {
        const matchingLeads = await prisma.lead.findMany({
          where: {
            userId,
            confidenceScore: { gte: input.minConfidence },
            verificationStatus: { in: input.allowedStatuses },
            ...(input.targetIndustry ? { industry: input.targetIndustry } : {}),
            ...(input.targetRole
              ? { jobTitle: { contains: input.targetRole, mode: 'insensitive' } }
              : {}),
          },
          select: { id: true },
          take: 250,
        })

        if (matchingLeads.length > 0) {
          await prisma.campaignLead.createMany({
            data: matchingLeads.map((lead) => ({
              campaignId: campaign.id,
              leadId: lead.id,
            })),
            skipDuplicates: true,
          })
        }
      }

      res.status(201).json(campaign)
    } catch (error) {
      next(error)
    }
  },
)

campaignsRouter.patch(
  '/:id',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const existing = await prisma.campaign.findFirst({
        where: { id, userId },
      })
      if (!existing) {
        throw new AppError(404, 'Campaign not found', 'CAMPAIGN_NOT_FOUND')
      }

      const input = updateCampaignSchema.parse(req.body)
      const updated = await prisma.campaign.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.channel !== undefined ? { channel: input.channel } : {}),
          ...(input.targetIndustry !== undefined ? { targetIndustry: input.targetIndustry } : {}),
          ...(input.targetRole !== undefined ? { targetRole: input.targetRole } : {}),
          ...(input.minConfidence !== undefined ? { minConfidence: input.minConfidence } : {}),
          ...(input.allowedStatuses !== undefined ? { allowedStatuses: input.allowedStatuses } : {}),
          ...(input.webhookUrl !== undefined ? { webhookUrl: input.webhookUrl } : {}),
        },
      })

      res.json(updated)
    } catch (error) {
      next(error)
    }
  },
)

campaignsRouter.post(
  '/:id/leads',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const campaign = await prisma.campaign.findFirst({
        where: { id, userId },
      })
      if (!campaign) {
        throw new AppError(404, 'Campaign not found', 'CAMPAIGN_NOT_FOUND')
      }

      const input = addCampaignLeadsSchema.parse(req.body)
      const ownedLeads = await prisma.lead.findMany({
        where: {
          userId,
          id: { in: input.leadIds },
        },
        select: { id: true },
      })

      if (ownedLeads.length === 0) {
        throw new AppError(400, 'No valid workspace leads selected', 'NO_VALID_LEADS')
      }

      const result = await prisma.campaignLead.createMany({
        data: ownedLeads.map((lead) => ({
          campaignId: campaign.id,
          leadId: lead.id,
        })),
        skipDuplicates: true,
      })

      res.status(201).json({
        addedCount: result.count,
        requestedCount: ownedLeads.length,
      })
    } catch (error) {
      next(error)
    }
  },
)

campaignsRouter.delete(
  '/:id/leads/:leadId',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const leadId = requireParam(req, 'leadId')
      const campaign = await prisma.campaign.findFirst({
        where: { id, userId },
      })
      if (!campaign) {
        throw new AppError(404, 'Campaign not found', 'CAMPAIGN_NOT_FOUND')
      }

      await prisma.campaignLead.deleteMany({
        where: {
          campaignId: campaign.id,
          leadId,
        },
      })

      res.status(204).send()
    } catch (error) {
      next(error)
    }
  },
)

campaignsRouter.delete(
  '/:id',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const campaign = await prisma.campaign.findFirst({
        where: { id, userId },
      })
      if (!campaign) {
        throw new AppError(404, 'Campaign not found', 'CAMPAIGN_NOT_FOUND')
      }

      await prisma.campaign.delete({ where: { id: campaign.id } })
      res.status(204).send()
    } catch (error) {
      next(error)
    }
  },
)
