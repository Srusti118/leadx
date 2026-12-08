import { z } from 'zod'
import { verificationStatuses } from './dork.js'

export const exportFormats = ['CSV', 'WEBHOOK'] as const
export type ExportFormat = (typeof exportFormats)[number]

export const exportStatuses = ['QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED'] as const
export type ExportStatus = (typeof exportStatuses)[number]

export const exportColumns = [
  'fullName',
  'email',
  'jobTitle',
  'companyName',
  'companyDomain',
  'industry',
  'location',
  'companySize',
  'verificationStatus',
  'confidenceScore',
  'mxProvider',
  'linkedinUrl',
  'sourceUrl',
] as const

export type ExportColumn = (typeof exportColumns)[number]

export const createExportJobSchema = z
  .object({
    campaignId: z.string().trim().optional(),
    format: z.enum(exportFormats),
    webhookUrl: z
      .string()
      .trim()
      .url('Enter a valid webhook URL')
      .optional()
      .or(z.literal('')),
    minConfidence: z.coerce.number().int().min(0).max(100).default(70),
    allowedStatuses: z
      .array(z.enum(verificationStatuses))
      .min(1)
      .default(['VERIFIED']),
    columns: z
      .array(z.enum(exportColumns))
      .min(1, 'Select at least one export column')
      .default([
        'fullName',
        'email',
        'jobTitle',
        'companyName',
        'companyDomain',
        'industry',
        'location',
        'verificationStatus',
        'confidenceScore',
      ]),
    batchSize: z.coerce.number().int().min(1).max(100).default(25),
    rateLimitPerSecond: z.coerce.number().int().min(1).max(20).default(5),
  })
  .superRefine((data, ctx) => {
    if (data.format === 'WEBHOOK' && !data.webhookUrl && !data.campaignId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['webhookUrl'],
        message: 'Provide a webhook URL or select a campaign with a configured webhook URL',
      })
    }
  })

export type CreateExportJobInput = z.infer<typeof createExportJobSchema>
