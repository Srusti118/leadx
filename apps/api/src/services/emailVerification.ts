import dns from 'node:dns/promises'
import type { VerificationBreakdown, VerificationStatus } from '@leadx/shared'

const EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'guerrillamail.com',
  'tempmail.com',
  '10minutemail.com',
  'yopmail.com',
  'trashmail.com',
  'throwawaymail.com',
  'sharklasers.com',
  'maildrop.cc',
  'dispostable.com',
  'getnada.com',
  'temp-mail.org',
  'fakeinbox.com',
  'mintemail.com',
])

const TYPO_DOMAINS = new Set([
  'gmial.com',
  'gmai.com',
  'gamil.com',
  'hotnail.com',
  'yaho.com',
  'yahooo.com',
  'outlok.com',
  'outllok.com',
  'protomail.com',
  'icoud.com',
])

const ROLE_PREFIXES = new Set([
  'info',
  'support',
  'admin',
  'administrator',
  'sales',
  'hello',
  'contact',
  'team',
  'help',
  'billing',
  'careers',
  'jobs',
  'noreply',
  'no-reply',
  'press',
  'media',
  'partners',
  'office',
  'marketing',
  'security',
  'privacy',
  'legal',
])

const DNS_TIMEOUT_MS = 3500

const withTimeout = async <T>(promise: Promise<T>, fallback: T): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), DNS_TIMEOUT_MS)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export const normalizeEmail = (email: string): string => email.trim().toLowerCase()

const inferMailProvider = (mxExchanges: string[]): string | null => {
  const joined = mxExchanges.join(' ').toLowerCase()
  if (!joined) return null
  if (joined.includes('google.com') || joined.includes('googlemail.com')) {
    return 'Google Workspace'
  }
  if (joined.includes('outlook.com') || joined.includes('protection.outlook')) {
    return 'Microsoft 365'
  }
  if (joined.includes('protonmail.ch') || joined.includes('proton.me')) {
    return 'Proton Mail'
  }
  if (joined.includes('zoho.com') || joined.includes('zoho.in')) {
    return 'Zoho Mail'
  }
  if (joined.includes('amazonses.com')) {
    return 'Amazon SES'
  }
  if (joined.includes('mimecast.com')) {
    return 'Mimecast'
  }
  if (joined.includes('pphosted.com')) {
    return 'Proofpoint'
  }
  if (joined.includes('fastmail.com') || joined.includes('messagingengine.com')) {
    return 'Fastmail'
  }
  if (joined.includes('mx.cloudflare.net')) {
    return 'Cloudflare Email'
  }
  if (joined.includes('migadu.com')) {
    return 'Migadu'
  }
  return mxExchanges[0] ?? null
}

export interface EmailVerificationResult {
  email: string
  normalizedEmail: string
  verificationStatus: VerificationStatus
  confidenceScore: number
  breakdown: VerificationBreakdown
}

export const verifyEmailAddress = async (rawEmail: string): Promise<EmailVerificationResult> => {
  const normalized = normalizeEmail(rawEmail)
  const [localPart = '', domain = ''] = normalized.split('@')

  const syntaxValid =
    normalized.length <= 254 &&
    localPart.length >= 1 &&
    localPart.length <= 64 &&
    domain.length >= 3 &&
    EMAIL_REGEX.test(normalized)

  if (!syntaxValid) {
    return {
      email: rawEmail.trim(),
      normalizedEmail: normalized,
      verificationStatus: 'INVALID',
      confidenceScore: 0,
      breakdown: {
        syntaxValid: false,
        domainValid: false,
        mxFound: false,
        mxRecords: [],
        mailProvider: null,
        hasSpf: false,
        hasDmarc: false,
        isDisposable: false,
        isRoleBased: false,
        isTypoDomain: false,
        reason: 'Email failed RFC syntax validation',
      },
    }
  }

  const isDisposable = DISPOSABLE_DOMAINS.has(domain)
  const isTypoDomain = TYPO_DOMAINS.has(domain)
  const isRoleBased = ROLE_PREFIXES.has(localPart.split('+')[0] ?? localPart)

  if (isDisposable || isTypoDomain) {
    return {
      email: rawEmail.trim(),
      normalizedEmail: normalized,
      verificationStatus: 'INVALID',
      confidenceScore: isTypoDomain ? 15 : 10,
      breakdown: {
        syntaxValid: true,
        domainValid: false,
        mxFound: false,
        mxRecords: [],
        mailProvider: null,
        hasSpf: false,
        hasDmarc: false,
        isDisposable,
        isRoleBased,
        isTypoDomain,
        reason: isDisposable
          ? 'Disposable or temporary email domain rejected'
          : 'Common domain typo detected',
      },
    }
  }

  const [mxRaw, txtRaw, dmarcRaw, ipv4Raw] = await Promise.all([
    withTimeout(
      dns.resolveMx(domain).catch(() => [] as Array<{ exchange: string; priority: number }>),
      [],
    ),
    withTimeout(dns.resolveTxt(domain).catch(() => [] as string[][]), []),
    withTimeout(dns.resolveTxt(`_dmarc.${domain}`).catch(() => [] as string[][]), []),
    withTimeout(dns.resolve4(domain).catch(() => [] as string[]), []),
  ])

  const mxRecords = [...mxRaw]
    .sort((a, b) => a.priority - b.priority)
    .slice(0, 5)
    .map((record) => ({
      exchange: record.exchange.toLowerCase(),
      priority: record.priority,
    }))

  const mxFound = mxRecords.length > 0
  const domainValid = mxFound || ipv4Raw.length > 0
  const hasSpf = txtRaw.some((chunks) => chunks.join('').toLowerCase().includes('v=spf1'))
  const hasDmarc = dmarcRaw.some((chunks) => chunks.join('').toLowerCase().includes('v=dmarc1'))
  const mailProvider = inferMailProvider(mxRecords.map((item) => item.exchange))

  let score = 25 // Valid syntax
  if (mxFound) score += 40
  if (domainValid) score += 8
  if (hasSpf) score += 4
  if (hasDmarc) score += 3
  score += isRoleBased ? 6 : 15
  if (!isDisposable && !isTypoDomain) score += 5

  score = Math.max(0, Math.min(100, score))

  let verificationStatus: VerificationStatus = 'INVALID'
  let reason = 'Domain lacks valid MX records and DNS mail routing'

  if (!mxFound && domainValid) {
    verificationStatus = 'RISKY'
    score = Math.min(score, 48)
    reason = 'Domain resolves via A record but no MX mail exchanger records were found'
  } else if (mxFound && isRoleBased) {
    verificationStatus = score >= 82 ? 'RISKY' : 'RISKY'
    reason = `Valid MX (${mailProvider ?? 'Custom'}), but role-based inbox (${localPart}@) has higher bounce/filter risk`
  } else if (mxFound && score >= 75) {
    verificationStatus = 'VERIFIED'
    reason = `Syntax valid, ${mxRecords.length} MX record(s) verified via ${mailProvider ?? 'DNS'}${hasSpf ? ' with SPF' : ''}${hasDmarc ? '/DMARC' : ''}`
  } else if (mxFound) {
    verificationStatus = 'RISKY'
    reason = 'MX records present, partial domain authentication signals'
  }

  return {
    email: rawEmail.trim(),
    normalizedEmail: normalized,
    verificationStatus,
    confidenceScore: score,
    breakdown: {
      syntaxValid: true,
      domainValid,
      mxFound,
      mxRecords,
      mailProvider,
      hasSpf,
      hasDmarc,
      isDisposable: false,
      isRoleBased,
      isTypoDomain: false,
      reason,
    },
  }
}
