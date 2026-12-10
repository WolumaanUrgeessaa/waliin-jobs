import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { env } from '../../config/env.js';
import {
  clearSessionCookies,
  createSession,
  deleteSession,
  readSessionId,
  setSessionCookies,
} from '../../lib/session.js';
import { requireAuth } from '../../middleware/auth.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { issueEmailVerificationToken, sendEmailVerification, verifyEmailToken } from '../../services/accountVerification.js';
import { getSettings, type SecuritySettings } from '../../services/settings.js';
import { writeAuditLog } from '../../utils/audit.js';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: async () => (await getSettings('security') as SecuritySettings).loginAttemptLimit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many login attempts; try again later' } },
});

const candidateRegistrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

const candidateLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: async () => (await getSettings('security') as SecuritySettings).loginAttemptLimit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

const registrationSchema = (minimum: number) => z.object({
  email: z.email().max(254),
  name: z.string().trim().min(1).max(200),
  password: z.string().min(minimum).max(200),
});

export const adminAuthRouter = Router();

adminAuthRouter.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    const valid = user?.passwordHash ? await verifyPassword(user.passwordHash, password) : false;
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
    const authUser = { id: user.id, email: user.email, name: user.name, role: user.role, photoUrl: user.photoUrl };
    const { sessionId, csrfToken, ttlSeconds } = await createSession(authUser);
    setSessionCookies(res, sessionId, csrfToken, ttlSeconds);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await writeAuditLog({ req, actorUserId: user.id, action: 'auth.login', entityType: 'user', entityId: user.id });
    res.json({ user: authUser });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/candidate/register', candidateRegistrationLimiter, async (req, res, next) => {
  try {
    const security = await getSettings('security') as SecuritySettings;
    if (!security.publicRegistration) {
      throw new ApiError(403, 'Candidate registration is currently closed', 'REGISTRATION_CLOSED');
    }
    if (security.emailVerificationRequired && !env.EMAIL_ENABLED) {
      throw new ApiError(503, 'Email verification is required but email delivery is not configured', 'EMAIL_VERIFICATION_UNAVAILABLE');
    }

    const body = registrationSchema(security.passwordMinLength).parse(req.body);
    const email = body.email.toLowerCase();
    const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) {
      throw new ApiError(409, 'An account with this email already exists', 'EMAIL_IN_USE');
    }

    const user = await prisma.user.create({
      data: {
        email,
        name: body.name,
        passwordHash: await hashPassword(body.password),
        role: 'CANDIDATE',
        isActive: !security.accountApprovalRequired,
        emailVerificationRequired: security.emailVerificationRequired,
        candidateProfile: { create: {} },
      },
      select: { id: true, email: true, name: true, role: true, photoUrl: true },
    });

    let verificationEmailSent = false;
    if (security.emailVerificationRequired) {
      const token = await issueEmailVerificationToken(user.id);
      try {
        await sendEmailVerification(user.email, user.id, token);
        verificationEmailSent = true;
      } catch {
        // Account and token persist; the candidate can use the resend endpoint.
      }
    }

    if (security.accountApprovalRequired || security.emailVerificationRequired) {
      res.status(201).json({
        user,
        awaitingApproval: security.accountApprovalRequired,
        requiresEmailVerification: security.emailVerificationRequired,
        verificationEmailSent,
      });
      return;
    }

    const { sessionId, csrfToken, ttlSeconds } = await createSession(user);
    setSessionCookies(res, sessionId, csrfToken, ttlSeconds);
    res.status(201).json({
      user,
      awaitingApproval: false,
      requiresEmailVerification: false,
      verificationEmailSent: false,
    });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/candidate/verify-email', async (req, res, next) => {
  try {
    const { token } = z.object({ token: z.string().min(1).max(200) }).parse(req.body);
    const result = await verifyEmailToken(token);
    res.json({ data: { verified: true, ...result } });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/candidate/resend-verification', candidateRegistrationLimiter, async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.email().max(254) }).parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, email: true, role: true, emailVerificationRequired: true, emailVerifiedAt: true },
    });
    if (user?.role === 'CANDIDATE' && user.emailVerificationRequired && !user.emailVerifiedAt && env.EMAIL_ENABLED) {
      const token = await issueEmailVerificationToken(user.id);
      try {
        await sendEmailVerification(user.email, user.id, token);
      } catch {
        // Keep the response indistinguishable to prevent account enumeration.
      }
    }
    res.status(202).json({ message: 'If the account needs verification, a new email will be sent.' });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/candidate/login', candidateLoginLimiter, async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    const valid = user?.passwordHash ? await verifyPassword(user.passwordHash, password) : false;
    if (!user || !valid || user.role !== 'CANDIDATE') {
      throw new ApiError(401, 'Invalid candidate email or password', 'INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      throw new ApiError(403, 'Your account is awaiting administrator approval or has been disabled', 'ACCOUNT_INACTIVE');
    }
    if (user.emailVerificationRequired && !user.emailVerifiedAt) {
      throw new ApiError(403, 'Please verify your email address before signing in', 'EMAIL_NOT_VERIFIED');
    }
    const authUser = { id: user.id, email: user.email, name: user.name, role: user.role, photoUrl: user.photoUrl };
    const { sessionId, csrfToken, ttlSeconds } = await createSession(authUser);
    setSessionCookies(res, sessionId, csrfToken, ttlSeconds);
    res.json({ user: authUser });
  } catch (err) {
    next(err);
  }
});

adminAuthRouter.post('/logout', async (req, res, next) => {
  try {
    const sessionId = readSessionId(req);
    if (sessionId) await deleteSession(sessionId);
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

function selfPatchSchema(minimum: number) {
  return z.object({
    name: z.string().trim().min(1).max(200).optional(),
    currentPassword: z.string().min(1).max(200).optional(),
    newPassword: z.string().min(minimum).max(200).optional(),
  }).refine(
    (data) => !(data.newPassword && !data.currentPassword),
    { message: 'Current password is required to set a new password', path: ['currentPassword'] },
  );
}

// PATCH /api/v1/admin/auth/me — update own name or password using the configured password policy.
adminAuthRouter.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const security = await getSettings('security') as SecuritySettings;
    const body = selfPatchSchema(security.passwordMinLength).parse(req.body);
    const userId = req.user!.id;

    let passwordHash: string | undefined;
    if (body.newPassword) {
      const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
      const valid = user.passwordHash
        ? await verifyPassword(user.passwordHash, body.currentPassword!)
        : false;
      if (!valid) throw new ApiError(400, 'Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
      passwordHash = await hashPassword(body.newPassword);
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: { id: true, email: true, name: true, role: true, photoUrl: true },
    });

    await writeAuditLog({
      req,
      actorUserId: userId,
      action: 'auth.self_updated',
      entityType: 'user',
      entityId: userId,
      safeMetadata: { nameChanged: body.name !== undefined, passwordChanged: Boolean(passwordHash) },
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});
