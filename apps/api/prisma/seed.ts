import 'dotenv/config'
import crypto from 'node:crypto'
import { auth } from '../src/lib/auth.js'
import { logger } from '../src/lib/logger.js'
import { prisma } from '../src/lib/prisma.js'
import { runPipelineExecution } from '../src/services/pipelineRunner.js'

const DEMO_EMAIL = 'demo@leadx.app'
const DEMO_PASSWORD = 'LeadXDemo#2026'
const DEMO_NAME = 'Srusti Patel'

const main = async (): Promise<void> => {
  logger.info('Starting LeadX database seed...')

  let user = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } })

  if (!user) {
    await auth.api.signUpEmail({
      body: {
        name: DEMO_NAME,
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
      },
    })
    user = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } })
    logger.info({ email: DEMO_EMAIL }, 'Created demo workspace user')
  }

  if (!user) {
    throw new Error('Failed to create or locate demo user')
  }

  const existingLeadCount = await prisma.lead.count({ where: { userId: user.id } })
  if (existingLeadCount === 0) {
    const run = await prisma.pipelineRun.create({
      data: {
        userId: user.id,
        name: 'Initial B2B SaaS & DevTools Discovery',
        mode: 'SAMPLE_DATASET',
        dorkQuery: 'intitle:team "Developer Tools" OR "FinTech" "@"',
        targetDomains: [
          'linear.app',
          'posthog.com',
          'resend.com',
          'supabase.com',
          'razorpay.com',
          'vercel.com',
          'postman.com',
        ],
        status: 'QUEUED',
      },
    })

    await runPipelineExecution(run.id, user.id, {
      name: run.name,
      mode: 'SAMPLE_DATASET',
      dorkQuery: run.dorkQuery,
      targetDomains: run.targetDomains,
      industry: '',
      location: '',
      jobRole: '',
      maxPagesPerDomain: 2,
      verifyEmails: true,
    })
    logger.info('Seeded starter B2B prospects and MX verification records')
  }

  const existingCampaignCount = await prisma.campaign.count({ where: { userId: user.id } })
  if (existingCampaignCount === 0) {
    const campaign = await prisma.campaign.create({
      data: {
        userId: user.id,
        name: 'Q4 DevTools & SaaS Decision Makers',
        description: 'Verified founders and engineering leaders with >= 75 confidence score',
        channel: 'EMAIL_OUTREACH',
        targetIndustry: 'Developer Tools',
        targetRole: 'Founder',
        minConfidence: 75,
        allowedStatuses: ['VERIFIED'],
        webhookUrl: 'http://localhost:4000/api/exports/webhook-sandbox',
        webhookSecret: `whsec_${crypto.randomBytes(20).toString('hex')}`,
      },
    })

    const verifiedLeads = await prisma.lead.findMany({
      where: {
        userId: user.id,
        verificationStatus: 'VERIFIED',
      },
      select: { id: true },
    })

    if (verifiedLeads.length > 0) {
      await prisma.campaignLead.createMany({
        data: verifiedLeads.map((lead) => ({
          campaignId: campaign.id,
          leadId: lead.id,
        })),
        skipDuplicates: true,
      })
    }
    logger.info({ campaignId: campaign.id }, 'Seeded starter campaign list')
  }

  logger.info('LeadX seed completed successfully')
}

main()
  .catch((err) => {
    logger.error({ err }, 'Seed script failed')
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
