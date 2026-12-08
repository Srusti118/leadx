import swaggerJsdoc from 'swagger-jsdoc'
import { env } from '@/lib/env.js'

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'LeadX API — B2B Lead Generation & Enrichment Platform',
      version: '1.0.0',
      description:
        'Production REST API for targeted search dorking pipelines, domain parsing & enrichment, MX/DNS email verification, Zod-validated campaign segmentation, and rate-limited CSV/Webhook exports.',
    },
    servers: [
      {
        url: env.BETTER_AUTH_URL,
        description: 'API Server',
      },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'better-auth.session_token',
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            error: { type: 'string' },
            message: { type: 'string' },
            details: { type: 'array', items: { type: 'object' } },
          },
        },
        Lead: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            fullName: { type: 'string' },
            email: { type: 'string', format: 'email' },
            jobTitle: { type: 'string' },
            companyName: { type: 'string' },
            companyDomain: { type: 'string' },
            industry: { type: 'string' },
            location: { type: 'string' },
            companySize: { type: 'string' },
            verificationStatus: {
              type: 'string',
              enum: ['VERIFIED', 'RISKY', 'INVALID', 'UNVERIFIED'],
            },
            confidenceScore: { type: 'integer', minimum: 0, maximum: 100 },
          },
        },
        Campaign: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            name: { type: 'string' },
            channel: {
              type: 'string',
              enum: ['EMAIL_OUTREACH', 'WEBHOOK_SYNC', 'CRM_ENRICHMENT'],
            },
            minConfidence: { type: 'integer' },
            webhookUrl: { type: 'string' },
          },
        },
      },
    },
    security: [{ cookieAuth: [] }],
    paths: {
      '/health': {
        get: {
          tags: ['System'],
          summary: 'Health check including database connectivity',
          security: [],
          responses: {
            '200': { description: 'Service is healthy' },
            '503': { description: 'Database unavailable' },
          },
        },
      },
      '/api/leads': {
        get: {
          tags: ['Leads'],
          summary: 'List leads with multi-facet filtering and cached pagination',
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20 } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'industry', in: 'query', schema: { type: 'string' } },
            { name: 'location', in: 'query', schema: { type: 'string' } },
            { name: 'companySize', in: 'query', schema: { type: 'string' } },
            { name: 'jobRole', in: 'query', schema: { type: 'string' } },
            {
              name: 'verificationStatus',
              in: 'query',
              schema: {
                type: 'string',
                enum: ['VERIFIED', 'RISKY', 'INVALID', 'UNVERIFIED'],
              },
            },
            { name: 'minConfidence', in: 'query', schema: { type: 'integer' } },
          ],
          responses: {
            '200': { description: 'Paginated leads list and facet counts' },
          },
        },
        post: {
          tags: ['Leads'],
          summary: 'Create, enrich, verify, and deduplicate a single lead',
          responses: {
            '201': { description: 'Lead created and verified' },
            '409': { description: 'Duplicate lead email' },
          },
        },
      },
      '/api/leads/quick-find': {
        post: {
          tags: ['Leads'],
          summary: 'Find HR contacts, phone numbers, and verified emails for a company or domain',
          responses: {
            '200': { description: 'Extracted phone numbers, company metadata, and verified leads' },
          },
        },
      },
      '/api/leads/verify-email': {
        post: {
          tags: ['Verification'],
          summary: 'Run syntax, MX record, SPF/DMARC, and confidence scoring on an email',
          responses: {
            '200': { description: 'Verification breakdown and confidence score' },
          },
        },
      },
      '/api/pipelines/run': {
        post: {
          tags: ['Pipelines'],
          summary: 'Start an automated search dorking and domain parsing pipeline',
          responses: {
            '202': { description: 'Pipeline queued and executing' },
          },
        },
      },
      '/api/campaigns': {
        get: {
          tags: ['Campaigns'],
          summary: 'List all campaign segments',
          responses: { '200': { description: 'Campaigns list' } },
        },
        post: {
          tags: ['Campaigns'],
          summary: 'Create a Zod-validated campaign list',
          responses: { '201': { description: 'Campaign created' } },
        },
      },
      '/api/exports': {
        get: {
          tags: ['Exports'],
          summary: 'List background export jobs and webhook deliveries',
          responses: { '200': { description: 'Export jobs list' } },
        },
        post: {
          tags: ['Exports'],
          summary: 'Queue a rate-limited CSV or Webhook export job',
          responses: { '202': { description: 'Export job queued' } },
        },
      },
    },
  },
  apis: [],
}

export const swaggerSpec = swaggerJsdoc(options)
