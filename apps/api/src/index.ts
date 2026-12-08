import { createApp } from '@/app.js'
import { env } from '@/lib/env.js'
import { logger } from '@/lib/logger.js'
import { prisma } from '@/lib/prisma.js'

const app = createApp()

const server = app.listen(env.PORT, () => {
  logger.info(
    {
      port: env.PORT,
      env: env.NODE_ENV,
      docsUrl: `${env.BETTER_AUTH_URL}/api-docs`,
    },
    'LeadX API server listening',
  )
})

const shutdown = async (signal: string): Promise<void> => {
  logger.info({ signal }, 'Shutting down LeadX API gracefully')
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
}

process.on('SIGINT', () => {
  void shutdown('SIGINT')
})

process.on('SIGTERM', () => {
  void shutdown('SIGTERM')
})
