import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { verifyPassword } from '../../lib/password.js';
import {
  clearSessionCookies,
  createSession,
  deleteSession,
  readSessionId,
  setSessionCookies,
} from '../../lib/session.js';
import { requireAuth } from '../../middleware/auth.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many login attempts; try again later' } },
});

const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

export const adminAuthRouter = Router();

adminAuthRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    const valid = user ? await verifyPassword(user.passwordHash, password) : false;
    if (!user || !valid || !user.isActive) {
      await writeAuditLog({
        req,
        action: 'auth.login_failed',
        entityType: 'user',
        entityId: user?.id ?? null,
        safeMetadata: { email: normalizedEmail },
      });
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }
    const authUser = { id: user.id, email: user.email, name: user.name, role: user.role };
    const { sessionId, csrfToken } = await createSession(authUser);
    setSessionCookies(res, sessionId, csrfToken);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await writeAuditLog({ req, actorUserId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id });
    res.json({ user: authUser });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/logout', async (req, res, next) => {
  try {
    const sessionId = readSessionId(req);
    if (sessionId) {
      await deleteSession(sessionId);
    }
    if (req.user) {
      await writeAuditLog({ req, action: 'auth.logout', entityType: 'user', entityId: req.user.id });
    }
    clearSessionCookies(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
