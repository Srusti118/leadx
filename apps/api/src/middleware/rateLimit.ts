import rateLimit from 'express-rate-limit'
import { env } from '@/lib/env.js'

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'RATE_LIMIT_EXCEEDED',
    message: 'Too many requests. Please slow down and try again shortly.',
  },
})

export const pipelineRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 12,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? req.ip ?? 'anonymous',
  message: {
    error: 'PIPELINE_RATE_LIMIT',
    message: 'Pipeline execution limit reached (12 runs/min). Wait before launching another.',
  },
})

export const exportRateLimiter = rateLimit({
  windowMs: env.EXPORT_RATE_LIMIT_WINDOW_MS,
  max: env.EXPORT_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? req.ip ?? 'anonymous',
  message: {
    error: 'EXPORT_RATE_LIMIT',
    message: 'Export job rate limit exceeded. Please wait before queuing another export.',
  },
})
