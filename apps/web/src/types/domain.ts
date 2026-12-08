import type {
  CampaignChannel,
  ExportFormat,
  ExportStatus,
  PipelineMode,
  PipelineStatus,
  VerificationBreakdown,
  VerificationStatus,
} from '@leadx/shared'

export interface CompanySummary {
  id: string
  name: string
  domain: string
  websiteUrl: string
  description: string
  techStack: string[]
  mxProvider: string | null
  hasSpf: boolean
  hasDmarc: boolean
  logoUrl: string | null
}

export interface LeadRecord {
  id: string
  companyId: string
  pipelineRunId: string | null
  fullName: string
  email: string
  normalizedEmail: string
  jobTitle: string
  seniority: string
  companyName: string
  companyDomain: string
  industry: string
  location: string
  companySize: string
  phone: string
  linkedinUrl: string
  sourceUrl: string
  dorkQuery: string
  verificationStatus: VerificationStatus
  confidenceScore: number
  verificationBreakdown: VerificationBreakdown | null
  verifiedAt: string | null
  notes: string
  createdAt: string
  company: CompanySummary
}

export interface LeadsResponse {
  items: LeadRecord[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
  summary: {
    totalLeads: number
    averageConfidence: number
    byStatus: Record<string, number>
    industries: Array<{ value: string; count: number }>
    companySizes: Array<{ value: string; count: number }>
  }
}

export interface PipelineLogEntry {
  timestamp: string
  stage: 'SEARCH' | 'CRAWL' | 'VERIFY' | 'DEDUPE' | 'SYSTEM'
  level: 'info' | 'warn' | 'error'
  message: string
}

export interface PipelineRunRecord {
  id: string
  name: string
  mode: PipelineMode
  dorkQuery: string
  targetDomains: string[]
  status: PipelineStatus
  discoveredUrlsCount: number
  crawledDomainsCount: number
  leadsExtractedCount: number
  deduplicatedCount: number
  verifiedCount: number
  logs: PipelineLogEntry[]
  errorMessage: string | null
  startedAt: string | null
  completedAt: string | null
  createdAt: string
}

export interface CampaignRecord {
  id: string
  name: string
  description: string
  channel: CampaignChannel
  targetIndustry: string
  targetRole: string
  minConfidence: number
  allowedStatuses: VerificationStatus[]
  webhookUrl: string
  webhookSecret: string
  createdAt: string
  updatedAt: string
  metrics: {
    totalLeads: number
    verifiedLeads: number
    avgConfidence: number
    exportJobsCount: number
  }
}

export interface CampaignDetailRecord extends Omit<CampaignRecord, 'metrics'> {
  leads: Array<{
    id: string
    addedAt: string
    lead: LeadRecord
  }>
}

export interface WebhookDeliveryRecord {
  id: string
  batchNumber: number
  recordsCount: number
  targetUrl: string
  httpStatus: number | null
  responseSnippet: string | null
  latencyMs: number
  attempt: number
  success: boolean
  errorMessage: string | null
  deliveredAt: string
}

export interface ExportJobRecord {
  id: string
  campaignId: string | null
  format: ExportFormat
  status: ExportStatus
  webhookUrl: string
  minConfidence: number
  allowedStatuses: VerificationStatus[]
  columns: string[]
  batchSize: number
  rateLimitPerSecond: number
  totalRecords: number
  processedRecords: number
  fileName: string | null
  errorMessage: string | null
  startedAt: string | null
  completedAt: string | null
  createdAt: string
  campaign: { name: string } | null
  deliveries: WebhookDeliveryRecord[]
}

export interface AuthProvidersInfo {
  emailPassword: boolean
  google: boolean
  github: boolean
  searchProvider: string
}
