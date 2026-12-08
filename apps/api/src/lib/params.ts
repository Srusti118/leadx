import type { Request } from 'express'
import { AppError } from '@/middleware/errorHandler.js'

export const requireParam = (req: Request, key: string): string => {
  const value = req.params[key]
  const resolved = Array.isArray(value) ? value[0] : value
  if (!resolved) {
    throw new AppError(400, `Missing route parameter: ${key}`, 'INVALID_PARAM')
  }
  return resolved
}
