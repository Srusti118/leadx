import { z } from 'zod'

export const pipelineModes = ['DORK_AND_DOMAIN', 'DIRECT_DOMAINS', 'SAMPLE_DATASET'] as const
export type PipelineMode = (typeof pipelineModes)[number]

export const pipelineStatuses = ['QUEUED', 'RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED'] as const
export type PipelineStatus = (typeof pipelineStatuses)[number]

export const runPipelineSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Pipeline run name must be at least 2 characters')
      .max(120),
    mode: z.enum(pipelineModes).default('DORK_AND_DOMAIN'),
    dorkQuery: z.string().trim().max(400).optional().default(''),
    targetDomains: z
      .array(
        z
          .string()
          .trim()
          .min(3)
          .max(180)
          .transform((value) =>
            value
              .replace(/^https?:\/\//i, '')
              .replace(/\/.*$/, '')
              .toLowerCase(),
          ),
      )
      .max(15, 'Maximum 15 domains per pipeline run')
      .optional()
      .default([]),
    industry: z.string().trim().max(80).optional().default(''),
    location: z.string().trim().max(80).optional().default(''),
    jobRole: z.string().trim().max(80).optional().default(''),
    maxPagesPerDomain: z.coerce.number().int().min(1).max(6).default(3),
    verifyEmails: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'DIRECT_DOMAINS' && data.targetDomains.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetDomains'],
        message: 'Provide at least one target domain when using Direct Domains mode',
      })
    }
    if (
      data.mode === 'DORK_AND_DOMAIN' &&
      !data.dorkQuery &&
      data.targetDomains.length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dorkQuery'],
        message: 'Provide a search dork query or target domains to crawl',
      })
    }
  })

export type RunPipelineInput = z.infer<typeof runPipelineSchema>
