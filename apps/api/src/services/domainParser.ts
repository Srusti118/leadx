import * as cheerio from 'cheerio'
import type { CompanySizeBucket, QuickFindIntent } from '@leadx/shared'
import { env } from '@/lib/env.js'
import { validateOutboundUrl } from '@/services/ssrfGuard.js'

const EMAIL_IN_TEXT_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,24}/g
const PHONE_IN_TEXT_REGEX =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-])\d{3,5}[\s.-]\d{3,5}(?:[\s.-]\d{2,4})?/g

const IGNORED_EMAIL_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'svg',
  'webp',
  'avif',
  'css',
  'js',
  'woff',
  'woff2',
])

const IGNORED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'sentry.io',
  'wixpress.com',
  'w3.org',
  'schema.org',
  'googleapis.com',
])

const USER_AGENT =
  'Mozilla/5.0 (compatible; LeadXBot/1.0; +https://leadx.app; B2B contact & company enrichment)'

export interface ExtractedContact {
  fullName: string
  email: string
  jobTitle: string
  phone: string
  linkedinUrl: string
  sourceUrl: string
}

export interface ExtractedPhone {
  number: string
  label: string
  sourceUrl: string
}

export interface ParsedDomainResult {
  domain: string
  websiteUrl: string
  companyName: string
  description: string
  industry: string
  location: string
  companySize: CompanySizeBucket
  techStack: string[]
  linkedinUrl: string | null
  twitterUrl: string | null
  githubUrl: string | null
  logoUrl: string | null
  pagesCrawled: number
  contacts: ExtractedContact[]
  phones: ExtractedPhone[]
  errors: string[]
}

const cleanText = (value: string): string => value.replace(/\s+/g, ' ').trim()

const titleCase = (value: string): string =>
  value
    .split(/[\s._-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')

const inferNameFromEmail = (email: string, companyName: string): string => {
  const local = (email.split('@')[0] ?? '').toLowerCase()
  const deptMap: Record<string, string> = {
    hr: 'HR & People Team',
    careers: 'Careers & Recruiting',
    jobs: 'Talent Acquisition',
    talent: 'Talent & HR',
    people: 'People Operations',
    recruiting: 'Recruiting Team',
    hello: 'General Inquiries',
    info: 'Information Desk',
    contact: 'Contact Desk',
    sales: 'Sales Team',
    support: 'Support Desk',
    partners: 'Partnerships Team',
    press: 'Media & Press',
    security: 'Security Team',
  }
  const deptLabel = deptMap[local]
  if (deptLabel) {
    return `${companyName} ${deptLabel}`
  }
  const cleaned = local.replace(/[0-9]+/g, '').trim()
  if (!cleaned) return `${companyName} Contact`
  return titleCase(cleaned)
}

const inferRoleFromEmailOrContext = (
  email: string,
  contextText: string,
  fallbackRole?: string,
): string => {
  const local = (email.split('@')[0] ?? '').toLowerCase()
  if (['hr', 'careers', 'jobs', 'talent', 'people', 'recruiting'].includes(local)) {
    return 'HR & Recruiting'
  }
  if (['sales', 'bd', 'partners', 'partnerships'].includes(local)) {
    return 'Sales & Partnerships'
  }
  if (['support', 'help', 'care'].includes(local)) {
    return 'Customer Support'
  }

  const titleMatch = contextText.match(
    /\b(CEO|CTO|COO|CFO|CHRO|Founder|Co-Founder|HR Manager|Head of HR|People Operations|Talent Acquisition|VP [^,\n|]+|Head of [^,\n|]+|Director of [^,\n|]+)\b/i,
  )
  return titleMatch?.[0] ?? fallbackRole ?? ''
}

const inferPhoneLabel = (contextText: string, fallback = 'Office / General'): string => {
  const lower = contextText.toLowerCase()
  if (
    lower.includes('hr') ||
    lower.includes('human resource') ||
    lower.includes('career') ||
    lower.includes('recruit') ||
    lower.includes('talent') ||
    lower.includes('people')
  ) {
    return 'HR & Careers'
  }
  if (lower.includes('sales') || lower.includes('enterprise') || lower.includes('business')) {
    return 'Sales'
  }
  if (lower.includes('support') || lower.includes('help') || lower.includes('customer')) {
    return 'Customer Support'
  }
  if (lower.includes('toll') || lower.includes('1800') || lower.includes('helpline')) {
    return 'Toll-Free / Helpline'
  }
  if (lower.includes('headquarter') || lower.includes('office') || lower.includes('desk')) {
    return 'Office Desk'
  }
  return fallback
}

const normalizePhoneCandidate = (raw: string): string | null => {
  const trimmed = cleanText(raw.replace(/^tel:/i, ''))
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 8 || digits.length > 15) return null
  // Filter obvious date patterns like 2024-01-15 or 1999-2026
  if (/^(19|20)\d{2}[-./]\d{1,2}[-./]\d{1,2}$/.test(trimmed)) return null
  if (/^\d{4}\s*[-–]\s*\d{4}$/.test(trimmed)) return null
  return trimmed
}

const inferIndustry = (text: string, fallbackIndustry?: string): string => {
  if (fallbackIndustry) return fallbackIndustry
  const lower = text.toLowerCase()
  if (lower.includes('fintech') || lower.includes('payment') || lower.includes('banking')) {
    return 'FinTech'
  }
  if (lower.includes('developer') || lower.includes('api') || lower.includes('sdk')) {
    return 'Developer Tools'
  }
  if (lower.includes('security') || lower.includes('compliance') || lower.includes('soc 2')) {
    return 'Cybersecurity'
  }
  if (
    lower.includes('artificial intelligence') ||
    lower.includes('llm') ||
    lower.includes('machine learning')
  ) {
    return 'AI & Data'
  }
  if (lower.includes('healthcare') || lower.includes('clinical') || lower.includes('patient')) {
    return 'HealthTech'
  }
  if (lower.includes('commerce') || lower.includes('checkout') || lower.includes('retail')) {
    return 'E-Commerce'
  }
  return 'SaaS'
}

const detectTechStack = (html: string): string[] => {
  const signals: Array<[string, RegExp]> = [
    ['Next.js', /__NEXT_DATA__|_next\/static/i],
    ['React', /react-root|data-reactroot|__react/i],
    ['Tailwind CSS', /tailwindcss|--tw-/i],
    ['Cloudflare', /cloudflare|cf-ray|challenges\.cloudflare/i],
    ['Stripe', /js\.stripe\.com|stripe/i],
    ['PostHog', /posthog/i],
    ['Intercom', /widget\.intercom\.io|intercom/i],
    ['HubSpot', /js\.hs-scripts\.com|hubspot/i],
    ['Segment', /cdn\.segment\.com/i],
    ['Sentry', /sentry\.io|browser\.sentry-cdn/i],
    ['Vercel', /vercel/i],
  ]

  const detected: string[] = []
  for (const [name, pattern] of signals) {
    if (pattern.test(html)) {
      detected.push(name)
    }
  }
  return detected
}

const isUsableEmail = (email: string): boolean => {
  const lower = email.toLowerCase()
  const [local = '', domain = ''] = lower.split('@')
  if (!local || !domain) return false
  if (IGNORED_EMAIL_DOMAINS.has(domain)) return false
  const tld = domain.split('.').pop() ?? ''
  if (IGNORED_EMAIL_EXTENSIONS.has(tld)) return false
  if (local.includes('noreply') || local.includes('no-reply')) return false
  return true
}

const fetchHtmlWithGuard = async (
  targetUrl: string,
): Promise<{ html: string; finalUrl: string } | null> => {
  const safety = await validateOutboundUrl(targetUrl)
  if (!safety.safe) {
    return null
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), env.PIPELINE_HTTP_TIMEOUT_MS)

  try {
    const response = await fetch(safety.normalizedUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
    })

    if (!response.ok) return null
    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.includes('text/html')) return null

    const html = await response.text()
    return {
      html: html.slice(0, 750_000),
      finalUrl: response.url || safety.normalizedUrl,
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const extractJsonLdContacts = (
  page$: cheerio.CheerioAPI,
  pageUrl: string,
  companyName: string,
  emailMap: Map<string, ExtractedContact>,
  phoneMap: Map<string, ExtractedPhone>,
): void => {
  page$('script[type="application/ld+json"]').each((_, element) => {
    const rawJson = page$(element).html()
    if (!rawJson) return
    try {
      const parsed = JSON.parse(rawJson) as unknown
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed]

      while (queue.length > 0) {
        const node = queue.shift()
        if (!node || typeof node !== 'object') continue
        const record = node as Record<string, unknown>

        if (Array.isArray(record['@graph'])) {
          queue.push(...record['@graph'])
        }
        if (Array.isArray(record.contactPoint)) {
          queue.push(...record.contactPoint)
        } else if (record.contactPoint && typeof record.contactPoint === 'object') {
          queue.push(record.contactPoint)
        }

        const telephone = typeof record.telephone === 'string' ? record.telephone : ''
        const contactType =
          typeof record.contactType === 'string' ? record.contactType : 'Company Contact'
        if (telephone) {
          const normalized = normalizePhoneCandidate(telephone)
          if (normalized) {
            const digitsKey = normalized.replace(/\D/g, '')
            if (!phoneMap.has(digitsKey)) {
              phoneMap.set(digitsKey, {
                number: normalized,
                label: inferPhoneLabel(contactType, contactType),
                sourceUrl: pageUrl,
              })
            }
          }
        }

        const mail = typeof record.email === 'string' ? record.email.replace(/^mailto:/i, '') : ''
        if (mail && isUsableEmail(mail) && !emailMap.has(mail.toLowerCase())) {
          const name = typeof record.name === 'string' ? record.name : ''
          const jobTitle =
            typeof record.jobTitle === 'string'
              ? record.jobTitle
              : inferRoleFromEmailOrContext(mail, contactType)
          emailMap.set(mail.toLowerCase(), {
            fullName: name || inferNameFromEmail(mail, companyName),
            email: mail.toLowerCase(),
            jobTitle,
            phone: normalizePhoneCandidate(telephone) ?? '',
            linkedinUrl: '',
            sourceUrl: pageUrl,
          })
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  })
}

export const crawlAndParseDomain = async (
  rawDomain: string,
  options?: {
    maxPages?: number
    intent?: QuickFindIntent
    fallbackIndustry?: string
    fallbackLocation?: string
    fallbackJobRole?: string
  },
): Promise<ParsedDomainResult> => {
  const domain = rawDomain
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/.*$/, '')
    .trim()
    .toLowerCase()

  const rootUrl = `https://${domain}`
  const maxPages = options?.maxPages ?? 4
  const errors: string[] = []

  const defaultCompanyName = titleCase(domain.split('.')[0] ?? domain)
  const result: ParsedDomainResult = {
    domain,
    websiteUrl: rootUrl,
    companyName: defaultCompanyName,
    description: '',
    industry: options?.fallbackIndustry || 'SaaS',
    location: options?.fallbackLocation || '',
    companySize: '11-50',
    techStack: [],
    linkedinUrl: null,
    twitterUrl: null,
    githubUrl: null,
    logoUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
    pagesCrawled: 0,
    contacts: [],
    phones: [],
    errors,
  }

  const homePage = await fetchHtmlWithGuard(rootUrl)
  if (!homePage) {
    errors.push(`Unable to fetch ${rootUrl} (blocked, unreachable, or timed out)`)
    return result
  }

  result.pagesCrawled += 1
  const $ = cheerio.load(homePage.html)

  const ogSiteName = cleanText($('meta[property="og:site_name"]').attr('content') ?? '')
  const pageTitle = cleanText($('title').text()).split(/[|\-–—:]/)[0]?.trim() ?? ''
  const metaDescription = cleanText(
    $('meta[name="description"]').attr('content') ??
      $('meta[property="og:description"]').attr('content') ??
      '',
  )

  result.companyName = ogSiteName || pageTitle || defaultCompanyName
  result.description = metaDescription.slice(0, 320)
  result.techStack = detectTechStack(homePage.html)

  const discoveredSubpages = new Set<string>()
  const socialLinks: { linkedin?: string; twitter?: string; github?: string } = {}
  const emailMap = new Map<string, ExtractedContact>()
  const phoneMap = new Map<string, ExtractedPhone>()

  const inspectPage = (html: string, pageUrl: string): void => {
    const page$ = cheerio.load(html)
    const bodyText = cleanText(page$('body').text())

    if (!result.industry || result.industry === 'SaaS') {
      result.industry = inferIndustry(
        `${result.description} ${bodyText.slice(0, 2000)}`,
        options?.fallbackIndustry,
      )
    }

    extractJsonLdContacts(page$, pageUrl, result.companyName, emailMap, phoneMap)

    page$('a[href]').each((_, element) => {
      const href = page$(element).attr('href')?.trim() ?? ''
      if (!href) return

      if (href.toLowerCase().startsWith('tel:')) {
        const normalizedPhone = normalizePhoneCandidate(href)
        if (normalizedPhone) {
          const digitsKey = normalizedPhone.replace(/\D/g, '')
          const parentText = cleanText(page$(element).parent().text())
          if (!phoneMap.has(digitsKey)) {
            phoneMap.set(digitsKey, {
              number: normalizedPhone,
              label: inferPhoneLabel(`${pageUrl} ${parentText}`),
              sourceUrl: pageUrl,
            })
          }
        }
        return
      }

      if (href.toLowerCase().startsWith('mailto:')) {
        const rawMail = href.slice(7).split('?')[0]?.trim() ?? ''
        if (isUsableEmail(rawMail) && !emailMap.has(rawMail.toLowerCase())) {
          const anchorText = cleanText(page$(element).text())
          const parentText = cleanText(page$(element).parent().text())
          const inferredName =
            anchorText && !anchorText.includes('@') && anchorText.length < 50
              ? anchorText
              : inferNameFromEmail(rawMail, result.companyName)

          emailMap.set(rawMail.toLowerCase(), {
            fullName: inferredName,
            email: rawMail.toLowerCase(),
            jobTitle: inferRoleFromEmailOrContext(rawMail, parentText, options?.fallbackJobRole),
            phone: '',
            linkedinUrl: '',
            sourceUrl: pageUrl,
          })
        }
        return
      }

      const lowerHref = href.toLowerCase()
      if (lowerHref.includes('linkedin.com/company/') && !socialLinks.linkedin) {
        socialLinks.linkedin = href
      } else if (
        (lowerHref.includes('twitter.com/') || lowerHref.includes('x.com/')) &&
        !socialLinks.twitter
      ) {
        socialLinks.twitter = href
      } else if (lowerHref.includes('github.com/') && !socialLinks.github) {
        socialLinks.github = href
      }

      if (
        lowerHref.includes('/contact') ||
        lowerHref.includes('/about') ||
        lowerHref.includes('/team') ||
        lowerHref.includes('/company') ||
        lowerHref.includes('/career') ||
        lowerHref.includes('/jobs') ||
        lowerHref.includes('/people') ||
        lowerHref.includes('/hr') ||
        lowerHref.includes('/support')
      ) {
        try {
          const resolved = new URL(href, pageUrl)
          if (resolved.hostname.endsWith(domain) && resolved.toString() !== pageUrl) {
            discoveredSubpages.add(resolved.toString())
          }
        } catch {
          // Ignore malformed relative links
        }
      }
    })

    const regexEmails = bodyText.match(EMAIL_IN_TEXT_REGEX) ?? []
    for (const candidate of regexEmails) {
      const lower = candidate.toLowerCase()
      if (isUsableEmail(lower) && !emailMap.has(lower)) {
        emailMap.set(lower, {
          fullName: inferNameFromEmail(lower, result.companyName),
          email: lower,
          jobTitle: inferRoleFromEmailOrContext(lower, pageUrl, options?.fallbackJobRole),
          phone: '',
          linkedinUrl: '',
          sourceUrl: pageUrl,
        })
      }
    }

    const regexPhones = bodyText.match(PHONE_IN_TEXT_REGEX) ?? []
    for (const candidate of regexPhones) {
      const normalizedPhone = normalizePhoneCandidate(candidate)
      if (!normalizedPhone) continue
      const digitsKey = normalizedPhone.replace(/\D/g, '')
      if (phoneMap.has(digitsKey)) continue
      const idx = bodyText.indexOf(candidate)
      const windowText =
        idx >= 0 ? bodyText.slice(Math.max(0, idx - 60), idx + candidate.length + 60) : pageUrl
      phoneMap.set(digitsKey, {
        number: normalizedPhone,
        label: inferPhoneLabel(`${pageUrl} ${windowText}`),
        sourceUrl: pageUrl,
      })
    }
  }

  inspectPage(homePage.html, homePage.finalUrl)

  const prioritySubpages = Array.from(discoveredSubpages).sort((a, b) => {
    const scoreUrl = (u: string): number => {
      const lower = u.toLowerCase()
      if (options?.intent === 'HR_AND_CAREERS') {
        if (lower.includes('career') || lower.includes('hr') || lower.includes('people')) return 0
        if (lower.includes('contact')) return 1
        return 2
      }
      if (lower.includes('contact')) return 0
      if (lower.includes('career') || lower.includes('team')) return 1
      return 2
    }
    return scoreUrl(a) - scoreUrl(b)
  })

  const fallbackSubpages = [
    `${rootUrl}/contact`,
    `${rootUrl}/careers`,
    `${rootUrl}/about`,
    `${rootUrl}/team`,
  ]

  const targetsToVisit = Array.from(new Set([...prioritySubpages, ...fallbackSubpages])).slice(
    0,
    Math.max(0, maxPages - 1),
  )

  for (const subUrl of targetsToVisit) {
    const subPage = await fetchHtmlWithGuard(subUrl)
    if (!subPage) continue
    result.pagesCrawled += 1
    inspectPage(subPage.html, subPage.finalUrl)
  }

  const phonesList = Array.from(phoneMap.values()).slice(0, 12)
  const hrPhone = phonesList.find((p) => p.label.toLowerCase().includes('hr'))?.number ?? ''
  const defaultPhone = phonesList[0]?.number ?? ''

  const contactsWithPhones = Array.from(emailMap.values())
    .slice(0, 15)
    .map((contact) => {
      if (contact.phone) return contact
      const isHrContact = contact.jobTitle.toLowerCase().includes('hr')
      return {
        ...contact,
        phone: isHrContact && hrPhone ? hrPhone : defaultPhone,
      }
    })

  result.linkedinUrl = socialLinks.linkedin ?? null
  result.twitterUrl = socialLinks.twitter ?? null
  result.githubUrl = socialLinks.github ?? null
  result.phones = phonesList
  result.contacts = contactsWithPhones

  return result
}
