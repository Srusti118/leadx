import { z } from 'zod'
import { verificationStatuses } from './dork.js'

export const campaignChannels = ['EMAIL_OUTREACH', 'WEBHOOK_SYNC', 'CRM_ENRICHMENT'] as const
export type CampaignChannel = (typeof campaignChannels)[number]

export const createCampaignSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Campaign name must be at least 2 characters')
    .max(100, 'Campaign name is too long'),
  description: z.string().trim().max(400).optional().default(''),
  channel: z.enum(campaignChannels).default('EMAIL_OUTREACH'),
  targetIndustry: z.string().trim().max(80).optional().default(''),
  targetRole: z.string().trim().max(80).optional().default(''),
  minConfidence: z.coerce.number().int().min(0).max(100).default(75),
  allowedStatuses: z
    .array(z.enum(verificationStatuses))
    .min(1, 'Select at least one allowed verification status')
    .default(['VERIFIED']),
  webhookUrl: z
    .string()
    .trim()
    .url('Enter a valid http(s) webhook URL')
    .optional()
    .or(z.literal('')),
  autoPopulate: z.boolean().default(false),
})

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>

export const updateCampaignSchema = createCampaignSchema.partial()
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>

export const addCampaignLeadsSchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1, 'Select at least one lead').max(500),
})

export type AddCampaignLeadsInput = z.infer<typeof addCampaignLeadsSchema>
