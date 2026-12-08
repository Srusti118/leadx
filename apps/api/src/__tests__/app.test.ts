import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/prisma.js', () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: { findUnique: vi.fn() },
    session: { findUnique: vi.fn() },
    lead: { findMany: vi.fn(), count: vi.fn(), groupBy: vi.fn(), aggregate: vi.fn() },
  },
}))

vi.mock('@/lib/auth.js', () => ({
  auth: {
    api: {
      getSession: vi.fn().mockResolvedValue(null),
    },
    handler: vi.fn(),
  },
}))

import { createApp } from '@/app.js'

describe('LeadX Express App wiring', () => {
  const app = createApp()

  it('returns healthy status from /health', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body.status).toBe('ok')
    expect(res.body.database).toBe('connected')
  })

  it('serves OpenAPI Swagger JSON at /api-docs.json', async () => {
    const res = await request(app).get('/api-docs.json')
    expect(res.status).toBe(200)
    expect(res.body.openapi).toBe('3.0.3')
    expect(res.body.paths['/api/leads']).toBeDefined()
    expect(res.body.paths['/api/pipelines/run']).toBeDefined()
  })

  it('enforces authentication on protected /api/leads route', async () => {
    const res = await request(app).get('/api/leads')
    expect(res.status).toBe(401)
    expect(res.body.error).toBe('Unauthorized')
  })

  it('exposes configured auth and search providers at /api/workspace/providers', async () => {
    const res = await request(app).get('/api/workspace/providers')
    expect(res.status).toBe(200)
    expect(res.body.emailPassword).toBe(true)
    expect(typeof res.body.searchProvider).toBe('string')
  })

  it('accepts signed payloads at /api/exports/webhook-sandbox', async () => {
    const res = await request(app)
      .post('/api/exports/webhook-sandbox')
      .set('X-LeadX-Event', 'leadx.export.batch')
      .set('X-LeadX-Signature', 'sha256=test')
      .send({ records: [{ email: 'karri@linear.app' }] })

    expect(res.status).toBe(200)
    expect(res.body.received).toBe(true)
    expect(res.body.receiptId).toMatch(/^rcpt_/)
  })
})
