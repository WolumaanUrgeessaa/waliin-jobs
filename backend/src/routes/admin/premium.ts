import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { PREMIUM_FEATURES } from '../../services/premiumEntitlements.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminPremiumRouter = Router();

const planFields = z.object({
  name: z.string().trim().min(1).max(100),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100),
  billingCycle: z.enum(['MONTHLY', 'ANNUAL']),
  priceAmount: z.number().int().min(0).nullable(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  isActive: z.boolean(),
  features: z.array(z.enum(PREMIUM_FEATURES)).min(1).max(PREMIUM_FEATURES.length),
});
const createPlanSchema = planFields.extend({ isActive: z.boolean().default(false) });
const updatePlanSchema = planFields.partial();

adminPremiumRouter.get('/access-requests', async (req, res, next) => {
  try {
    const query = z.object({
      status: z.enum(['PENDING', 'APPROVED', 'DENIED']).default('PENDING'),
      q: z.string().trim().max(150).optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }).parse(req.query);
    const where = {
      status: query.status,
      ...(query.q ? { user: { is: { OR: [
        { name: { contains: query.q, mode: 'insensitive' as const } },
        { email: { contains: query.q, mode: 'insensitive' as const } },
      ] } } } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.premiumAccessRequest.findMany({
        where, orderBy: { createdAt: 'asc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize,
        include: { user: { select: { id: true, name: true, email: true, isActive: true } }, plan: { select: { id: true, name: true, slug: true, billingCycle: true, priceAmount: true, currency: true } } },
      }),
      prisma.premiumAccessRequest.count({ where }),
    ]);
    res.json({ data, pagination: { page: query.page, pageSize: query.pageSize, total } });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.post('/access-requests/:id/decision', async (req, res, next) => {
  try {
    const id = z.uuid().parse(req.params.id);
    const actorId = req.user?.id;
    if (!actorId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    const body = z.object({ decision: z.enum(['APPROVED', 'DENIED']), reason: z.string().trim().min(1).max(1000) }).parse(req.body);
    const existing = await prisma.premiumAccessRequest.findUnique({ where: { id }, include: { plan: { select: { slug: true } } } });
    if (!existing) throw new ApiError(404, 'Premium access request not found', 'NOT_FOUND');
    if (existing.status !== 'PENDING') throw new ApiError(409, 'Premium access request has already been decided', 'ACCESS_REQUEST_DECIDED');
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.premiumAccessRequest.updateMany({ where: { id, status: 'PENDING' }, data: { status: body.decision, decisionReason: body.reason, decidedByUserId: actorId, decidedAt: new Date() } });
      if (updated.count !== 1) throw new ApiError(409, 'Premium access request has already been decided', 'ACCESS_REQUEST_DECIDED');
      const action = body.decision === 'APPROVED' ? 'ACCESS_APPROVED' : 'ACCESS_DENIED';
      await tx.membershipHistory.create({ data: { userId: existing.userId, action, reason: body.reason, actorUserId: actorId, metadata: { requestId: id, planSlug: existing.plan?.slug ?? null } } });
      return tx.premiumAccessRequest.findUnique({ where: { id } });
    });
    await writeAuditLog({ req, action: `premium.access_request_${body.decision.toLowerCase()}`, entityType: 'premium_access_request', entityId: id, safeMetadata: { userId: existing.userId, planId: existing.planId, reason: body.reason } });
    res.json({ data: result });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.get('/plans', async (_req, res, next) => {
  try {
    const plans = await prisma.membershipPlan.findMany({ orderBy: [{ billingCycle: 'asc' }, { name: 'asc' }] });
    res.json({ data: plans });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.post('/plans', async (req, res, next) => {
  try {
    const payload = createPlanSchema.parse(req.body);
    const plan = await prisma.membershipPlan.create({ data: payload });
    await writeAuditLog({ req, action: 'premium.plan_created', entityType: 'membership_plan', entityId: plan.id, safeMetadata: { slug: plan.slug, billingCycle: plan.billingCycle, features: payload.features } });
    res.status(201).json({ data: plan });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.patch('/plans/:id', async (req, res, next) => {
  try {
    const id = z.uuid().parse(req.params.id);
    const payload = updatePlanSchema.parse(req.body);
    if (Object.keys(payload).length === 0) throw new ApiError(400, 'Provide at least one plan field to update', 'EMPTY_UPDATE');
    const existing = await prisma.membershipPlan.findUnique({ where: { id }, select: { id: true, slug: true, billingCycle: true } });
    if (!existing) throw new ApiError(404, 'Membership plan not found', 'NOT_FOUND');
    const plan = await prisma.membershipPlan.update({ where: { id }, data: payload });
    await writeAuditLog({ req, action: 'premium.plan_updated', entityType: 'membership_plan', entityId: id, safeMetadata: { fields: Object.keys(payload), slug: plan.slug } });
    res.json({ data: plan });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.get('/candidates', async (req, res, next) => {
  try {
    const query = z.object({
      q: z.string().trim().max(150).optional(),
      status: z.enum(['PENDING', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'REVOKED', 'CANCELLED']).optional(),
      source: z.enum(['ADMIN_WHITELIST', 'PAID', 'PROMOTIONAL']).optional(),
      expiresBefore: z.coerce.date().optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(50).default(20),
    }).parse(req.query);
    const where = {
      role: 'CANDIDATE' as const,
      ...(query.q ? { OR: [{ name: { contains: query.q, mode: 'insensitive' as const } }, { email: { contains: query.q, mode: 'insensitive' as const } }] } : {}),
      ...(query.status || query.source || query.expiresBefore ? { memberships: { some: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.source ? { source: query.source } : {}),
        ...(query.expiresBefore ? { expiresAt: { lte: query.expiresBefore } } : {}),
      } } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.user.findMany({ where, skip: (query.page - 1) * query.pageSize, take: query.pageSize, orderBy: { email: 'asc' }, select: { id: true, name: true, email: true, isActive: true, memberships: { include: { plan: true } }, premiumWhitelistEntries: true } }),
      prisma.user.count({ where }),
    ]);
    const history = items.length ? await prisma.membershipHistory.findMany({
      where: { userId: { in: items.map((item) => item.id) } },
      orderBy: { createdAt: 'desc' }, take: items.length * 20,
      include: { actor: { select: { id: true, name: true, email: true } } },
    }) : [];
    const historyByUser = new Map<string, typeof history>();
    for (const entry of history) {
      const entries = historyByUser.get(entry.userId) ?? [];
      if (entries.length < 20) entries.push(entry);
      historyByUser.set(entry.userId, entries);
    }
    res.json({ data: items.map((item) => ({ ...item, history: historyByUser.get(item.id) ?? [] })), pagination: { page: query.page, pageSize: query.pageSize, total } });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.post('/grants', async (req, res, next) => {
  try {
    const actorId = req.user?.id;
    if (!actorId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    const body = z.object({
      userId: z.uuid(),
      source: z.enum(['ADMIN_WHITELIST', 'PAID', 'PROMOTIONAL']).default('ADMIN_WHITELIST'),
      planId: z.uuid().optional(),
      reason: z.string().trim().min(1).max(1000),
      campaignName: z.string().trim().max(200).optional(),
      expiresAt: z.coerce.date().optional(),
    }).parse(req.body);
    if (body.source === 'PAID') {
      throw new ApiError(409, 'Paid membership activation requires a verified payment integration', 'PAYMENT_INTEGRATION_REQUIRED');
    }
    const user = await prisma.user.findUnique({ where: { id: body.userId }, select: { id: true, role: true, isActive: true } });
    if (!user || user.role !== 'CANDIDATE') throw new ApiError(404, 'Candidate not found', 'NOT_FOUND');
    if (!user.isActive) throw new ApiError(409, 'Inactive candidates cannot be granted premium access', 'ACCOUNT_INACTIVE');

    const plan = body.planId
      ? await prisma.membershipPlan.findFirst({ where: { id: body.planId, isActive: true } })
      : null;
    if (body.planId && !plan) throw new ApiError(400, 'Active membership plan not found', 'INVALID_PLAN');
    const configuredFeatures = Array.isArray(plan?.features)
      ? plan.features.filter((feature): feature is (typeof PREMIUM_FEATURES)[number] =>
        typeof feature === 'string' && PREMIUM_FEATURES.includes(feature as (typeof PREMIUM_FEATURES)[number]))
      : [];
    if (plan && configuredFeatures.length === 0) {
      throw new ApiError(400, 'Membership plan must grant at least one feature', 'PLAN_WITHOUT_FEATURES');
    }
    if (body.expiresAt && body.expiresAt <= new Date()) {
      throw new ApiError(400, 'Expiration must be in the future', 'INVALID_EXPIRATION');
    }

    const startsAt = new Date();
    const previousMembership = await prisma.membership.findUnique({ where: { userId: body.userId }, select: { id: true, status: true, expiresAt: true } });
    const wasExpired = previousMembership && (previousMembership.status !== 'ACTIVE' || Boolean(previousMembership.expiresAt && previousMembership.expiresAt <= startsAt));
    const result = await prisma.$transaction(async (tx) => {
      const membership = await tx.membership.upsert({
        where: { userId: body.userId },
        create: { userId: body.userId, planId: body.planId ?? null, source: body.source, status: 'ACTIVE', startsAt, expiresAt: body.expiresAt, reason: body.reason, grantedByUserId: actorId },
        update: { planId: body.planId ?? null, source: body.source, status: 'ACTIVE', startsAt, expiresAt: body.expiresAt, reason: body.reason, grantedByUserId: actorId, suspendedAt: null, cancelledAt: null, revokedAt: null },
      });
      if (body.source !== 'PAID') {
        await tx.premiumWhitelist.upsert({
          where: { userId: body.userId },
          create: { userId: body.userId, source: body.source, campaignName: body.campaignName ?? null, reason: body.reason, startsAt, expiresAt: body.expiresAt, grantedByUserId: actorId },
          update: { source: body.source, campaignName: body.campaignName ?? null, reason: body.reason, startsAt, expiresAt: body.expiresAt, grantedByUserId: actorId, revokedAt: null },
        });
      }
      await tx.membershipHistory.create({ data: { membershipId: membership.id, userId: body.userId, action: !previousMembership ? 'GRANTED' : wasExpired ? 'RENEWED' : 'MODIFIED', source: body.source, reason: body.reason, actorUserId: actorId, metadata: { campaignName: body.campaignName ?? null, expiresAt: body.expiresAt?.toISOString() ?? null, previousMembershipId: previousMembership?.id ?? null } } });
      return membership;
    });
    await writeAuditLog({ req, action: 'premium.membership_granted', entityType: 'membership', entityId: result.id, safeMetadata: { userId: body.userId, source: body.source, planId: body.planId ?? null, expiresAt: body.expiresAt?.toISOString() ?? null } });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.post('/:userId/cancel', async (req, res, next) => {
  try {
    const actorId = req.user?.id;
    if (!actorId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    const userId = z.uuid().parse(req.params.userId);
    const body = z.object({ reason: z.string().trim().min(1).max(1000) }).parse(req.body);
    const membership = await prisma.membership.findUnique({ where: { userId } });
    if (!membership) throw new ApiError(404, 'Membership not found', 'NOT_FOUND');
    if (membership.status !== 'ACTIVE') throw new ApiError(409, 'Only active memberships can be cancelled', 'INVALID_MEMBERSHIP_STATUS');
    const now = new Date();
    await prisma.$transaction([
      prisma.membership.update({ where: { id: membership.id }, data: { status: 'CANCELLED', cancelledAt: now } }),
      prisma.premiumWhitelist.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
      prisma.membershipHistory.create({ data: { membershipId: membership.id, userId, action: 'CANCELLED', source: membership.source, reason: body.reason, actorUserId: actorId } }),
    ]);
    await writeAuditLog({ req, action: 'premium.membership_cancelled', entityType: 'membership', entityId: membership.id, safeMetadata: { userId, reason: body.reason } });
    res.json({ data: { status: 'CANCELLED' } });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.post('/:userId/suspend', async (req, res, next) => {
  try {
    const actorId = req.user?.id;
    if (!actorId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    const body = z.object({ reason: z.string().trim().min(1).max(1000) }).parse(req.body);
    const userId = z.uuid().parse(req.params.userId);
    const membership = await prisma.membership.findUnique({ where: { userId } });
    if (!membership) throw new ApiError(404, 'Membership not found', 'NOT_FOUND');
    const now = new Date();
    await prisma.$transaction([
      prisma.membership.update({ where: { id: membership.id }, data: { status: 'SUSPENDED', suspendedAt: new Date() } }),
      prisma.premiumWhitelist.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
      prisma.membershipHistory.create({ data: { membershipId: membership.id, userId, action: 'SUSPENDED', source: membership.source, reason: body.reason, actorUserId: actorId } }),
    ]);
    await writeAuditLog({ req, action: 'premium.membership_suspended', entityType: 'membership', entityId: membership.id, safeMetadata: { userId, reason: body.reason } });
    res.json({ data: { status: 'SUSPENDED' } });
  } catch (error) {
    next(error);
  }
});

adminPremiumRouter.post('/:userId/revoke', async (req, res, next) => {
  try {
    const actorId = req.user?.id;
    if (!actorId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    const body = z.object({ reason: z.string().trim().min(1).max(1000) }).parse(req.body);
    const userId = z.uuid().parse(req.params.userId);
    const membership = await prisma.membership.findUnique({ where: { userId } });
    if (!membership) throw new ApiError(404, 'Membership not found', 'NOT_FOUND');
    await prisma.$transaction([
      prisma.membership.update({ where: { id: membership.id }, data: { status: 'REVOKED', revokedAt: new Date() } }),
      prisma.premiumWhitelist.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
      prisma.membershipHistory.create({ data: { membershipId: membership.id, userId, action: 'REVOKED', source: membership.source, reason: body.reason, actorUserId: actorId } }),
    ]);
    await writeAuditLog({ req, action: 'premium.membership_revoked', entityType: 'membership', entityId: membership.id, safeMetadata: { userId, reason: body.reason } });
    res.json({ data: { status: 'REVOKED' } });
  } catch (error) {
    next(error);
  }
});
