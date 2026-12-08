import { PrismaClient } from '@prisma/client'
import { env } from '@/lib/env.js'

const globalForPrisma = globalThis as unknown as {
  prismaClient?: PrismaClient
}

export const prisma =
  globalForPrisma.prismaClient ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prismaClient = prisma
}
