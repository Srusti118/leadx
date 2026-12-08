import { Router, type NextFunction, type Request, type Response } from 'express'
import { runPipelineSchema } from '@leadx/shared'
import { requireParam } from '@/lib/params.js'
import { prisma } from '@/lib/prisma.js'
import { requireAuth } from '@/middleware/auth.js'
import { AppError } from '@/middleware/errorHandler.js'
import { pipelineRateLimiter } from '@/middleware/rateLimit.js'
import { runPipelineExecution } from '@/services/pipelineRunner.js'

export const pipelinesRouter = Router()

pipelinesRouter.use(requireAuth)

pipelinesRouter.get(
  '/',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const runs = await prisma.pipelineRun.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      })
      res.json({ items: runs })
    } catch (error) {
      next(error)
    }
  },
)

pipelinesRouter.get(
  '/:id',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const id = requireParam(req, 'id')
      const run = await prisma.pipelineRun.findFirst({
        where: { id, userId },
        include: {
          leads: {
            take: 25,
            orderBy: { confidenceScore: 'desc' },
          },
        },
      })

      if (!run) {
        throw new AppError(404, 'Pipeline run not found', 'PIPELINE_NOT_FOUND')
      }

      res.json(run)
    } catch (error) {
      next(error)
    }
  },
)

pipelinesRouter.post(
  '/run',
  pipelineRateLimiter,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user!.id
      const input = runPipelineSchema.parse(req.body)

      const createdRun = await prisma.pipelineRun.create({
        data: {
          userId,
          name: input.name,
          mode: input.mode,
          dorkQuery: input.dorkQuery,
          targetDomains: input.targetDomains,
          status: 'QUEUED',
          logs: [
            {
              timestamp: new Date().toISOString(),
              stage: 'SYSTEM',
              level: 'info',
              message: 'Pipeline run queued for execution',
            },
          ],
        },
      })

      // Launch asynchronously so client gets immediate 202 and polls status via TanStack Query
      void runPipelineExecution(createdRun.id, userId, input)

      res.status(202).json(createdRun)
    } catch (error) {
      next(error)
    }
  },
)
