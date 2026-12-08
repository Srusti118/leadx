import { describe, expect, it } from 'vitest'
import { buildCsvFromLeads, signWebhookPayload } from '@/services/exportWorker.js'

describe('exportWorker utilities', () => {
  it('generates RFC-4180 CSV and neutralizes formula injection', () => {
    const csv = buildCsvFromLeads(
      [
        {
          id: 'lead_1',
          fullName: '=HYPERLINK("http://evil.com","Click")',
          email: 'jane@acme.com',
          jobTitle: 'VP, Engineering',
          companyName: 'Acme "Cloud"',
          companyDomain: 'acme.com',
          industry: 'SaaS',
          location: 'Austin, TX',
          companySize: '51-200',
          verificationStatus: 'VERIFIED',
          confidenceScore: 95,
          linkedinUrl: '',
          sourceUrl: 'https://acme.com/team',
          company: { mxProvider: 'Google Workspace' },
        },
      ],
      ['fullName', 'email', 'jobTitle', 'companyName', 'confidenceScore'],
    )

    const lines = csv.split('\r\n')
    expect(lines[0]).toBe('fullName,email,jobTitle,companyName,confidenceScore')
    expect(lines[1]).toContain('\'=HYPERLINK(""http://evil.com"",""Click"")')
    expect(lines[1]).toContain('"VP, Engineering"')
    expect(lines[1]).toContain('"Acme ""Cloud"""')
  })

  it('produces deterministic HMAC-SHA256 webhook signatures', () => {
    const sigA = signWebhookPayload('{"hello":"world"}', 'whsec_test')
    const sigB = signWebhookPayload('{"hello":"world"}', 'whsec_test')
    const sigC = signWebhookPayload('{"hello":"other"}', 'whsec_test')

    expect(sigA).toHaveLength(64)
    expect(sigA).toBe(sigB)
    expect(sigA).not.toBe(sigC)
  })
})
