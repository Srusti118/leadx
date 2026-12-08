import { z } from 'zod'
import { companySizeBuckets, verificationStatuses } from './dork.js'

export const leadSortFields = [
  'createdAt',
  'confidenceScore',
  'fullName',
  'companyName',
  'verificationStatus',
] as const

export type LeadSortField = (typeof leadSortFields)[number]

export const leadFilterSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  industry: z.string().trim().max(80).optional(),
  location: z.string().trim().max(80).optional(),
  companySize: z.enum(companySizeBuckets).optional(),
  jobRole: z.string().trim().max(80).optional(),
  verificationStatus: z.enum(verificationStatuses).optional(),
  minConfidence: z.coerce.number().int().min(0).max(100).optional(),
  pipelineRunId: z.string().trim().optional(),
  sortBy: z.enum(leadSortFields).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

export type LeadFilterQuery = z.infer<typeof leadFilterSchema>

export const createLeadSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email address required').max(180),
  jobTitle: z.string().trim().max(120).optional().default(''),
  companyName: z.string().trim().min(1, 'Company name is required').max(140),
  companyDomain: z
    .string()
    .trim()
    .min(3, 'Company domain is required')
    .max(140)
    .regex(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, 'Enter a valid domain like acme.com'),
  industry: z.string().trim().max(80).optional().default('SaaS'),
  location: z.string().trim().max(100).optional().default(''),
  companySize: z.enum(companySizeBuckets).optional().default('11-50'),
  linkedinUrl: z.string().trim().url('Invalid LinkedIn URL').optional().or(z.literal('')),
  sourceUrl: z.string().trim().url('Invalid source URL').optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
})

export type CreateLeadInput = z.infer<typeof createLeadSchema>

export const verifyEmailInputSchema = z.object({
  email: z.string().trim().min(3, 'Enter an email to verify').max(254),
})

export type VerifyEmailInput = z.infer<typeof verifyEmailInputSchema>

export const bulkVerifySchema = z.object({
  leadIds: z.array(z.string().min(1)).min(1, 'Select at least one lead').max(100),
})

export type BulkVerifyInput = z.infer<typeof bulkVerifySchema>

export const quickFindIntents = [
  'HR_AND_CAREERS',
  'PHONES_AND_DESK',
  'LEADERSHIP',
  'ALL_CONTACTS',
] as const

export type QuickFindIntent = (typeof quickFindIntents)[number]

export const quickFindSchema = z.object({
  companyOrDomain: z
    .string()
    .trim()
    .min(2, 'Enter a company name or website (e.g. razorpay.com or Zoho)')
    .max(140),
  intent: z.enum(quickFindIntents).default('HR_AND_CAREERS'),
  location: z.string().trim().max(80).optional().default(''),
})

export type QuickFindInput = z.infer<typeof quickFindSchema>

export interface VerificationBreakdown {
  syntaxValid: boolean
  domainValid: boolean
  mxFound: boolean
  mxRecords: Array<{ exchange: string; priority: number }>
  mailProvider: string | null
  hasSpf: boolean
  hasDmarc: boolean
  isDisposable: boolean
  isRoleBased: boolean
  isTypoDomain: boolean
  reason: string
}
