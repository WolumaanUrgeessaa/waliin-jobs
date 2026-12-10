import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { hashPassword } from '../../lib/password.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { getSettings, type SecuritySettings } from '../../services/settings.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminUsersRouter = Router();

const userSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  emailVerificationRequired: true,
  emailVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const createUserSchema = (minimum: number) => z.object({
  email: z.email().max(254),
  name: z.string().max(200).nullish(),
  role: z.enum(['ADMIN', 'EDITOR']),
  password: z.string().min(minimum, `Password must be at least ${minimum} characters`).max(200),
});

const patchUserSchema = (minimum: number) => z.object({
  name: z.string().max(200).nullish(),
  role: z.enum(['ADMIN', 'EDITOR']).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(minimum).max(200).optional(),
});

adminUsersRouter.get('/', async (_req, res, next) => {
  try {
    const data = await prisma.user.findMany({ select: userSelect, orderBy: { createdAt: 'asc' } });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.post('/', async (req, res, next) => {
  try {
    const security = await getSettings('security') as SecuritySettings;
    const body = createUserSchema(security.passwordMinLength).parse(req.body);
    const passwordHash = await hashPassword(body.password);
    const user = await prisma.user.create({
      data: {
        email: body.email.toLowerCase(),
        name: body.name ?? null,
        role: body.role,
        passwordHash,
      },
      select: userSelect,
    });
    await writeAuditLog({ req, action: 'user.created', entityType: 'user', entityId: user.id, safeMetadata: { email: user.email, role: user.role } });
    res.status(201).json({ data: user });
  } catch (err) {
    next(err);
  }
});

adminUsersRouter.patch('/:id', async (req, res, next) => {
  try {
    const security = await getSettings('security') as SecuritySettings;
    const body = patchUserSchema(security.passwordMinLength).parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new ApiError(400, 'No fields to update', 'BAD_REQUEST');
    }
    const targetId = req.params.id;
    if (req.user?.id === targetId && (body.isActive === false || (body.role !== undefined && body.role !== 'ADMIN'))) {
      throw new ApiError(400, 'You cannot demote or deactivate your own account', 'SELF_LOCKOUT');
    }
    const passwordHash = body.password ? await hashPassword(body.password) : undefined;
    const user = await prisma.user.update({
      where: { id: targetId },
      data: {
        name: body.name === undefined ? undefined : body.name,
        role: body.role,
        isActive: body.isActive,
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: userSelect,
    });
    await writeAuditLog({
      req,
      action: 'user.updated',
      entityType: 'user',
      entityId: user.id,
      safeMetadata: { fields: Object.keys(body).filter((f) => f !== 'password'), passwordChanged: Boolean(passwordHash) },
    });
    res.json({ data: user });
  } catch (err) {
    next(err);
  }
});
