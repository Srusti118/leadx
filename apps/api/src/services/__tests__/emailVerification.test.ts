import { beforeEach, describe, expect, it, vi } from 'vitest'

const dnsMock = vi.hoisted(() => ({
  resolveMx: vi.fn(),
  resolveTxt: vi.fn(),
  resolve4: vi.fn(),
}))

vi.mock('node:dns/promises', () => ({
  default: dnsMock,
}))

import { normalizeEmail, verifyEmailAddress } from '@/services/emailVerification.js'

describe('emailVerification service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('normalizes email addresses cleanly', () => {
    expect(normalizeEmail('  Jane.Doe@Linear.APP  ')).toBe('jane.doe@linear.app')
  })

  it('rejects malformed email syntax with 0 confidence', async () => {
    const result = await verifyEmailAddress('not-an-email')
    expect(result.verificationStatus).toBe('INVALID')
    expect(result.confidenceScore).toBe(0)
    expect(result.breakdown.syntaxValid).toBe(false)
  })

  it('rejects disposable email domains', async () => {
    const result = await verifyEmailAddress('user@mailinator.com')
    expect(result.verificationStatus).toBe('INVALID')
    expect(result.breakdown.isDisposable).toBe(true)
    expect(dnsMock.resolveMx).not.toHaveBeenCalled()
  })

  it('rejects common domain typos', async () => {
    const result = await verifyEmailAddress('founder@gmial.com')
    expect(result.verificationStatus).toBe('INVALID')
    expect(result.breakdown.isTypoDomain).toBe(true)
  })

  it('marks personal inbox with valid MX, SPF, and DMARC as VERIFIED', async () => {
    dnsMock.resolveMx.mockResolvedValue([
      { exchange: 'aspmx.l.google.com', priority: 1 },
      { exchange: 'alt1.aspmx.l.google.com', priority: 5 },
    ])
    dnsMock.resolveTxt.mockImplementation(async (host: string) => {
      if (host.startsWith('_dmarc.')) return [['v=DMARC1; p=reject']]
      return [['v=spf1 include:_spf.google.com ~all']]
    })
    dnsMock.resolve4.mockResolvedValue(['104.18.1.1'])

    const result = await verifyEmailAddress('karri@linear.app')
    expect(result.verificationStatus).toBe('VERIFIED')
    expect(result.confidenceScore).toBe(100)
    expect(result.breakdown.mailProvider).toBe('Google Workspace')
    expect(result.breakdown.hasSpf).toBe(true)
    expect(result.breakdown.hasDmarc).toBe(true)
  })

  it('flags role-based inbox with valid MX as RISKY', async () => {
    dnsMock.resolveMx.mockResolvedValue([{ exchange: 'mx.zoho.com', priority: 10 }])
    dnsMock.resolveTxt.mockResolvedValue([])
    dnsMock.resolve4.mockResolvedValue(['1.2.3.4'])

    const result = await verifyEmailAddress('sales@acme.com')
    expect(result.verificationStatus).toBe('RISKY')
    expect(result.breakdown.isRoleBased).toBe(true)
    expect(result.breakdown.mailProvider).toBe('Zoho Mail')
  })
})
