import { z } from 'zod'

export const companySizeBuckets = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+',
] as const

export type CompanySizeBucket = (typeof companySizeBuckets)[number]

export const verificationStatuses = [
  'VERIFIED',
  'RISKY',
  'INVALID',
  'UNVERIFIED',
] as const

export type VerificationStatus = (typeof verificationStatuses)[number]

export const dorkBuilderSchema = z.object({
  site: z.string().trim().max(120).optional().default(''),
  intitle: z.string().trim().max(120).optional().default(''),
  inurl: z.string().trim().max(120).optional().default(''),
  exactPhrases: z.string().trim().max(240).optional().default(''),
  emailPattern: z.string().trim().max(120).optional().default(''),
  excludeTerms: z.string().trim().max(160).optional().default(''),
  filetype: z.string().trim().max(20).optional().default(''),
  industry: z.string().trim().max(80).optional().default(''),
  location: z.string().trim().max(80).optional().default(''),
  jobRole: z.string().trim().max(80).optional().default(''),
})

export type DorkBuilderInput = z.infer<typeof dorkBuilderSchema>

export const buildDorkQueryString = (input: Partial<DorkBuilderInput>): string => {
  const parts: string[] = []

  const site = input.site?.trim()
  if (site) {
    parts.push(`site:${site}`)
  }

  const intitle = input.intitle?.trim()
  if (intitle) {
    parts.push(intitle.includes(' ') ? `intitle:"${intitle}"` : `intitle:${intitle}`)
  }

  const inurl = input.inurl?.trim()
  if (inurl) {
    parts.push(`inurl:${inurl}`)
  }

  const filetype = input.filetype?.trim().replace(/^\./, '')
  if (filetype) {
    parts.push(`filetype:${filetype}`)
  }

  const exactPhrases = input.exactPhrases?.trim()
  if (exactPhrases) {
    const phrases = exactPhrases
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
    for (const phrase of phrases) {
      parts.push(`"${phrase}"`)
    }
  }

  const jobRole = input.jobRole?.trim()
  if (jobRole) {
    parts.push(`"${jobRole}"`)
  }

  const industry = input.industry?.trim()
  if (industry) {
    parts.push(`"${industry}"`)
  }

  const location = input.location?.trim()
  if (location) {
    parts.push(`"${location}"`)
  }

  const emailPattern = input.emailPattern?.trim()
  if (emailPattern) {
    parts.push(`"${emailPattern}"`)
  }

  const excludeTerms = input.excludeTerms?.trim()
  if (excludeTerms) {
    const terms = excludeTerms
      .split(/[\s,]+/)
      .map((term) => term.trim().replace(/^-/, ''))
      .filter(Boolean)
    for (const term of terms) {
      parts.push(`-${term}`)
    }
  }

  return parts.join(' ')
}

export interface DorkPreset {
  id: string
  label: string
  description: string
  builder: DorkBuilderInput
  suggestedDomains: string[]
}

export const DORK_PRESETS: DorkPreset[] = [
  {
    id: 'saas-eng-leaders',
    label: 'SaaS Engineering Leaders',
    description: 'VP/Head of Engineering at B2B SaaS companies with direct contact pages',
    builder: {
      site: '',
      intitle: 'team',
      inurl: 'about',
      exactPhrases: 'B2B SaaS, Engineering',
      emailPattern: '@',
      excludeTerms: 'jobs careers intern',
      filetype: '',
      industry: 'SaaS',
      location: 'San Francisco',
      jobRole: 'VP of Engineering',
    },
    suggestedDomains: ['linear.app', 'posthog.com', 'resend.com', 'supabase.com'],
  },
  {
    id: 'devtools-founders',
    label: 'DevTools Founders & CTOs',
    description: 'Technical founders publishing product & contact endpoints',
    builder: {
      site: '',
      intitle: 'contact',
      inurl: 'contact',
      exactPhrases: 'Developer Platform, API',
      emailPattern: 'hello@',
      excludeTerms: 'support tickets',
      filetype: '',
      industry: 'Developer Tools',
      location: 'Remote',
      jobRole: 'CTO',
    },
    suggestedDomains: ['vercel.com', 'turso.tech', 'trigger.dev', 'better-auth.com'],
  },
  {
    id: 'fintech-growth',
    label: 'FinTech Revenue & Growth',
    description: 'Revenue and partnership decision-makers in payments & fintech',
    builder: {
      site: '',
      intitle: 'partnerships',
      inurl: 'company',
      exactPhrases: 'Fintech, Payments',
      emailPattern: 'partners@',
      excludeTerms: 'press pdf',
      filetype: '',
      industry: 'FinTech',
      location: 'Bengaluru',
      jobRole: 'Head of Growth',
    },
    suggestedDomains: ['razorpay.com', 'stripe.com', 'cashfree.com'],
  },
]
