import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/services/ssrfGuard.js', () => ({
  validateOutboundUrl: vi.fn(async (url: string) => ({
    safe: true,
    normalizedUrl: url,
    hostname: 'acme.com',
  })),
}))

import { crawlAndParseDomain } from '@/services/domainParser.js'

describe('domainParser HR & phone extraction', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('extracts tel: links, JSON-LD ContactPoint phones, and HR emails', async () => {
    const sampleHtml = `
      <!doctype html>
      <html>
        <head>
          <title>Acme Tech | Cloud Platform</title>
          <meta name="description" content="B2B developer platform" />
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              "name": "Acme Tech",
              "contactPoint": {
                "@type": "ContactPoint",
                "telephone": "+91 80 4123 4567",
                "contactType": "Human Resources"
              }
            }
          </script>
        </head>
        <body>
          <div>
            <p>HR &amp; Careers Desk: <a href="tel:+919876543210">+91 98765 43210</a></p>
            <a href="mailto:hr@acmetech.com">HR Team</a>
          </div>
        </body>
      </html>
    `

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(sampleHtml, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      ),
    )

    const result = await crawlAndParseDomain('acmetech.com', {
      maxPages: 1,
      intent: 'HR_AND_CAREERS',
    })

    expect(result.companyName).toBe('Acme Tech')
    expect(result.phones.length).toBeGreaterThanOrEqual(2)
    expect(result.phones.some((p) => p.label.toLowerCase().includes('hr'))).toBe(true)
    expect(result.contacts[0]?.email).toBe('hr@acmetech.com')
    expect(result.contacts[0]?.jobTitle).toBe('HR & Recruiting')
    expect(result.contacts[0]?.phone).toBeTruthy()
  })

  it('extracts Petpooja HR contact number (9898884926) for Chhavi', async () => {
    const petpoojaHtml = `
      <!doctype html>
      <html>
        <head>
          <title>Petpooja | Contact Us</title>
          <meta name="description" content="Restaurant POS and management software" />
        </head>
        <body>
          <div>
            <h2>HR &amp; Careers</h2>
            <p>Chhavi - HR Team: <a href="tel:9898884926">9898884926</a></p>
            <a href="mailto:hr@petpooja.com">hr@petpooja.com</a>
          </div>
        </body>
      </html>
    `

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(petpoojaHtml, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      ),
    )

    const result = await crawlAndParseDomain('petpooja.com', {
      maxPages: 1,
      intent: 'HR_AND_CAREERS',
    })

    expect(result.companyName).toBe('Petpooja')
    expect(result.phones.some((p) => p.number === '9898884926')).toBe(true)
    expect(result.contacts[0]?.email).toBe('hr@petpooja.com')
    expect(result.contacts[0]?.phone).toBe('9898884926')
  })
})
