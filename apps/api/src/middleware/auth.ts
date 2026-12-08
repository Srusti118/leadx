import type { NextFunction, Request, Response } from 'express'
import { fromNodeHeaders } from 'better-auth/node'
import { auth } from '@/lib/auth.js'

export interface AuthenticatedUser {
  id: string
  email: string
  name: string
  image?: string | null
  role?: string | null
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
      sessionId?: string
    }
  }
}

export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const sessionResult = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    })

    if (!sessionResult?.user || !sessionResult.session) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required. Please sign in to continue.',
      })
      return
    }

    req.user = {
      id: sessionResult.user.id,
      email: sessionResult.user.email,
      name: sessionResult.user.name,
      image: sessionResult.user.image,
      role: (sessionResult.user as { role?: string }).role ?? 'member',
    }
    req.sessionId = sessionResult.session.id
    next()
  } catch (error) {
    next(error)
  }
}
