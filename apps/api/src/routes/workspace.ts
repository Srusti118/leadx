import { Router, type NextFunction, type Request, type Response } from 'express'
import { env } from '@/lib/env.js'
import { prisma } from '@/lib/prisma.js'
import { requireAuth } from '@/middleware/auth.js'
import { runPipelineExecution } from '@/services/pipelineRunner.js'

export const workspaceRouter = Router()

workspaceRouter.get('/providers', (_req: Request, res: Response): void => {
  res.json({
    emailPassword: true,
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    searchProvider: env.SERPER_API_KEY
      ? 'serper'
      : env.GOOGLE_CSE_API_KEY && env.GOOGLE_CSE_CX
        ? 'google_cse'
        : 'duckduckgo',
  })
})

workspaceRouter.post(
  '/seed-sample',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const run = await prisma.pipelineRun.create({
        data: {
          userId,
          name: 'Starter B2B Prospect Dataset',
          mode: 'SAMPLE_DATASET',
          dorkQuery: '"SaaS" OR "Developer Tools" OR "FinTech" verified prospects',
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

      await runPipelineExecution(run.id, userId, {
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

      const refreshed = await prisma.pipelineRun.findUnique({ where: { id: run.id } })
      res.status(201).json(refreshed)
    } catch (error) {
      next(error)
    }
  },
)
