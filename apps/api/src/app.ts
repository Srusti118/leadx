import cors from 'cors'
import express, {
  type Express,
  type Request,
  type RequestHandler,
  type Response,
} from 'express'
import helmet from 'helmet'
import { toNodeHandler } from 'better-auth/node'
import { pinoHttp } from 'pino-http'
import swaggerUi from 'swagger-ui-express'
import { auth } from '@/lib/auth.js'
import { env } from '@/lib/env.js'
import { logger } from '@/lib/logger.js'
import { prisma } from '@/lib/prisma.js'
import { swaggerSpec } from '@/lib/swagger.js'
import { errorHandler } from '@/middleware/errorHandler.js'
import { apiRateLimiter } from '@/middleware/rateLimit.js'
import { campaignsRouter } from '@/routes/campaigns.js'
import { exportsRouter } from '@/routes/exports.js'
import { leadsRouter } from '@/routes/leads.js'
import { pipelinesRouter } from '@/routes/pipelines.js'
import { workspaceRouter } from '@/routes/workspace.js'

export const createApp = (): Express => {
  const app = express()

  app.set('trust proxy', 1)

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    }) as unknown as RequestHandler,
  )

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOriginList.includes(origin)) {
          callback(null, true)
          return
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`))
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    }),
  )

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }))
  }

  // Better Auth handler MUST be mounted before express.json()
  const authHandler = toNodeHandler(auth) as unknown as RequestHandler
  app.all('/api/auth/*', authHandler)

  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true }))
  app.use('/api', apiRateLimiter)

  app.get('/health', async (_req: Request, res: Response): Promise<void> => {
    try {
      await prisma.$queryRaw`SELECT 1`
      res.json({
        status: 'ok',
        service: 'leadx-api',
        database: 'connected',
        timestamp: new Date().toISOString(),
      })
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'leadx-api',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      })
    }
  })

  app.get('/api-docs.json', (_req: Request, res: Response): void => {
    res.json(swaggerSpec)
  })
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec))

  app.use('/api/workspace', workspaceRouter)
  app.use('/api/leads', leadsRouter)
  app.use('/api/pipelines', pipelinesRouter)
  app.use('/api/campaigns', campaignsRouter)
  app.use('/api/exports', exportsRouter)

  app.use((_req: Request, res: Response): void => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'API route not found',
    })
  })

  app.use(errorHandler)

  return app
}
