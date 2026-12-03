import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';
import { getPremiumEntitlementSnapshot } from '../services/premiumEntitlements.js';

export const premiumRouter = Router();

premiumRouter.get('/', async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    res.json({ data: await getPremiumEntitlementSnapshot(userId) });
  } catch (error) {
    next(error);
  }
});

premiumRouter.post('/access-request', async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    const body = z.object({
      planSlug: z.string().trim().min(1).max(100).optional(),
      reason: z.string().trim().max(1000).optional(),
    }).parse(req.body);

    const plan = body.planSlug
      ? await prisma.membershipPlan.findFirst({ where: { slug: body.planSlug, isActive: true }, select: { id: true } })
      : null;
    if (body.planSlug && !plan) throw new ApiError(404, 'Active membership plan not found', 'PLAN_NOT_FOUND');
    const pending = await prisma.premiumAccessRequest.findFirst({ where: { userId, status: 'PENDING' }, select: { id: true } });
    if (pending) throw new ApiError(409, 'You already have a premium access request awaiting review', 'ACCESS_REQUEST_PENDING');
    const request = await prisma.premiumAccessRequest.create({ data: { userId, planId: plan?.id ?? null, reason: body.reason ?? null } });
    await prisma.membershipHistory.create({
      data: { userId, action: 'ACCESS_REQUESTED', reason: body.reason ?? null, metadata: { requestId: request.id, planSlug: body.planSlug ?? null } },
    });
    res.status(201).json({ data: { id: request.id, status: request.status } });
  } catch (error) {
    next(error);
  }
});
