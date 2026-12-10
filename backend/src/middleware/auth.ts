import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { getSession, readSessionId, refreshSession } from '../lib/session.js';
import type { UserRole } from '../generated/prisma/client.js';
import { ApiError } from './errorHandler.js';

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const sessionId = readSessionId(req);
    if (!sessionId) {
      throw new ApiError(401, 'Authentication required', 'UNAUTHENTICATED');
    }
    const session = await getSession(sessionId);
    if (!session) {
      throw new ApiError(401, 'Session expired or invalid', 'UNAUTHENTICATED');
    }
    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user || !user.isActive) {
      throw new ApiError(401, 'Account is inactive', 'UNAUTHENTICATED');
    }
    req.user = { id: user.id, email: user.email, name: user.name, role: user.role, photoUrl: user.photoUrl };
    void refreshSession(sessionId, session.ttlSeconds).catch(() => undefined);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'Authentication required', 'UNAUTHENTICATED'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ApiError(403, 'Insufficient permissions', 'FORBIDDEN'));
      return;
    }
    next();
  };
}
