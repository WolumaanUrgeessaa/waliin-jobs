import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import {
  clearSessionCookies,
  createSession,
  deleteSession,
  readSessionId,
  setSessionCookies,
} from '../lib/session.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { ApiError } from '../middleware/errorHandler.js';
import { getSettings, type SecuritySettings } from '../services/settings.js';
import { hashEmployerInvitationToken } from '../services/employerInvitations.js';
import { writeAuditLog } from '../utils/audit.js';

export const employerAuthRouter = Router();

const employerLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts; try again later' } },
});

const invitationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

const tokenSchema = z.object({ token: z.string().min(40).max(100) });
const loginSchema = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });

function assertUsableInvitation(invitation: {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
  organization: { status: string };
} | null, now = new Date()): asserts invitation is NonNullable<typeof invitation> {
  if (!invitation || invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt <= now) {
    throw new ApiError(410, 'This employer invitation is invalid, expired, or already used', 'INVITATION_UNAVAILABLE');
  }
  if (invitation.organization.status !== 'ACTIVE') {
    throw new ApiError(410, 'This employer organization is not accepting invitations', 'ORGANIZATION_UNAVAILABLE');
  }
}

employerAuthRouter.post('/login', employerLoginLimiter, async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    const valid = user?.passwordHash ? await verifyPassword(user.passwordHash, body.password) : false;
    if (!user || !valid || user.role !== 'EMPLOYER') {
      await writeAuditLog({ req, action: 'employer.auth.login_failed', entityType: 'user', entityId: user?.id ?? null, safeMetadata: { email } });
      throw new ApiError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }
    if (!user.isActive) throw new ApiError(403, 'This employer account is inactive', 'ACCOUNT_INACTIVE');

    const membership = await prisma.employerMembership.findFirst({
      where: { userId: user.id, status: 'ACTIVE', organization: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!membership) throw new ApiError(403, 'No active employer workspace is available for this account', 'EMPLOYER_ACCESS_INACTIVE');

    const authUser = { id: user.id, email: user.email, name: user.name, role: user.role, photoUrl: user.photoUrl };
    const { sessionId, csrfToken, ttlSeconds } = await createSession(authUser);
    setSessionCookies(res, sessionId, csrfToken, ttlSeconds);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await writeAuditLog({ req, actorUserId: user.id, action: 'employer.auth.login', entityType: 'user', entityId: user.id });
    res.json({ user: authUser });
  } catch (err) {
    next(err);
  }
});

employerAuthRouter.post('/invitations/preview', invitationLimiter, async (req, res, next) => {
  try {
    const { token } = tokenSchema.parse(req.body);
    const invitation = await prisma.employerInvitation.findUnique({
      where: { tokenHash: hashEmployerInvitationToken(token) },
      include: { organization: { select: { id: true, name: true, status: true } } },
    });
    assertUsableInvitation(invitation);
    const security = await getSettings('security') as SecuritySettings;
    res.json({
      data: {
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt,
        organization: { id: invitation.organization.id, name: invitation.organization.name },
        passwordMinLength: security.passwordMinLength,
      },
    });
  } catch (err) {
    next(err);
  }
});

employerAuthRouter.post('/invitations/accept', invitationLimiter, async (req, res, next) => {
  try {
    const body = z.object({
      token: z.string().min(40).max(100),
      name: z.string().trim().min(1).max(200).optional(),
      password: z.string().min(1).max(200),
    }).parse(req.body);
    const security = await getSettings('security') as SecuritySettings;
    const now = new Date();
    const tokenHash = hashEmployerInvitationToken(body.token);
    const invitation = await prisma.employerInvitation.findUnique({
      where: { tokenHash },
      include: { organization: { select: { id: true, name: true, status: true } } },
    });
    assertUsableInvitation(invitation, now);

    const existingUser = await prisma.user.findUnique({ where: { email: invitation.email } });
    if (existingUser && existingUser.role !== 'EMPLOYER') {
      throw new ApiError(409, 'This email is already registered with a different account type', 'INVITATION_ACCOUNT_ROLE_CONFLICT');
    }
    if (existingUser && !existingUser.isActive) {
      throw new ApiError(403, 'This employer account is inactive; contact the administrator', 'ACCOUNT_INACTIVE');
    }
    if (existingUser && (!existingUser.passwordHash || !(await verifyPassword(existingUser.passwordHash, body.password)))) {
      throw new ApiError(401, 'Invalid employer account password', 'INVALID_CREDENTIALS');
    }
    if (!existingUser && !body.name) {
      throw new ApiError(400, 'A name is required to create the employer account', 'NAME_REQUIRED');
    }
    if (!existingUser && body.password.length < security.passwordMinLength) {
      throw new ApiError(400, `Password must be at least ${security.passwordMinLength} characters`, 'PASSWORD_TOO_SHORT');
    }
    const passwordHash = existingUser ? undefined : await hashPassword(body.password);

    let accepted: {
      user: { id: string; email: string; name: string | null; role: 'EMPLOYER'; photoUrl: string | null };
      organization: { id: string; name: string };
    };
    try {
      accepted = await prisma.$transaction(async (tx) => {
        const currentInvitation = await tx.employerInvitation.findUnique({
          where: { id: invitation.id },
          include: { organization: { select: { id: true, name: true, status: true } } },
        });
        assertUsableInvitation(currentInvitation, now);

        const currentUser = await tx.user.findUnique({ where: { email: invitation.email } });
        let user;
        if (existingUser) {
          if (!currentUser || currentUser.id !== existingUser.id || currentUser.role !== 'EMPLOYER' || !currentUser.isActive) {
            throw new ApiError(409, 'Employer account changed while accepting the invitation', 'INVITATION_ACCOUNT_CHANGED');
          }
          user = currentUser;
        } else {
          if (currentUser) throw new ApiError(409, 'An account with this email already exists', 'INVITATION_ACCOUNT_ROLE_CONFLICT');
          user = await tx.user.create({
            data: {
              email: invitation.email,
              name: body.name!,
              passwordHash: passwordHash!,
              role: 'EMPLOYER',
              isActive: true,
              emailVerificationRequired: false,
              emailVerifiedAt: now,
            },
          });
        }

        const existingMembership = await tx.employerMembership.findUnique({
          where: { organizationId_userId: { organizationId: invitation.organization.id, userId: user.id } },
        });
        if (existingMembership?.status === 'ACTIVE') {
          throw new ApiError(409, 'This account is already a member of the organization', 'MEMBERSHIP_ALREADY_ACTIVE');
        }
        if (existingMembership) {
          await tx.employerMembership.update({
            where: { id: existingMembership.id },
            data: { role: invitation.role, status: 'ACTIVE' },
          });
        } else {
          await tx.employerMembership.create({
            data: { organizationId: invitation.organization.id, userId: user.id, role: invitation.role, status: 'ACTIVE' },
          });
        }

        const consumed = await tx.employerInvitation.updateMany({
          where: { id: invitation.id, tokenHash, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
          data: { acceptedAt: now },
        });
        if (consumed.count !== 1) {
          throw new ApiError(410, 'This employer invitation is invalid, expired, or already used', 'INVITATION_UNAVAILABLE');
        }
        return {
          user: { id: user.id, email: user.email, name: user.name, role: 'EMPLOYER' as const, photoUrl: user.photoUrl },
          organization: { id: invitation.organization.id, name: invitation.organization.name },
        };
      }, { isolationLevel: 'Serializable', timeout: 15_000 });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'P2002' || code === 'P2034') {
        throw new ApiError(409, 'This invitation has already been accepted or the account changed; sign in and contact the administrator if needed', 'INVITATION_ALREADY_USED');
      }
      throw err;
    }

    const { sessionId, csrfToken, ttlSeconds } = await createSession(accepted.user);
    setSessionCookies(res, sessionId, csrfToken, ttlSeconds);
    await writeAuditLog({
      actorUserId: accepted.user.id,
      action: 'employer.invitation.accepted',
      entityType: 'employer_invitation',
      entityId: invitation.id,
      safeMetadata: { organizationId: accepted.organization.id, email: accepted.user.email, role: invitation.role },
      req,
    });
    res.json({ data: accepted });
  } catch (err) {
    next(err);
  }
});

employerAuthRouter.get('/me', requireAuth, requireRole('EMPLOYER'), (req, res) => {
  res.json({ user: req.user });
});

employerAuthRouter.post('/logout', requireAuth, requireRole('EMPLOYER'), requireCsrf, async (req, res, next) => {
  try {
    const sessionId = readSessionId(req);
    if (sessionId) await deleteSession(sessionId);
    await writeAuditLog({ req, action: 'employer.auth.logout', entityType: 'user', entityId: req.user!.id });
    clearSessionCookies(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
