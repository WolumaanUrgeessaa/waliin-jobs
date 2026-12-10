import { prisma } from '../lib/prisma.js';

export const PREMIUM_FEATURES = [
  'advanced_cv_optimization',
  'enhanced_ai_application_assistance',
  'advanced_job_matching',
  'ai_career_assistant',
  'interview_preparation',
  'career_development_plans',
  'exclusive_job_opportunities',
  'priority_job_alerts',
  'advanced_career_analytics',
  'premium_career_resources',
  'featured_candidate_visibility',
] as const;

export type PremiumFeature = (typeof PREMIUM_FEATURES)[number];

function featureArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is PremiumFeature => typeof item === 'string' && PREMIUM_FEATURES.includes(item as PremiumFeature))
    : [];
}

export async function getPremiumEntitlementSnapshot(userId: string) {
  const [user, membership, whitelist, entitlements, history, plans, accessRequest] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, isActive: true } }),
    prisma.membership.findUnique({
      where: { userId },
      include: { plan: { select: { name: true, slug: true, billingCycle: true, priceAmount: true, currency: true, features: true } } },
    }),
    prisma.premiumWhitelist.findUnique({ where: { userId } }),
    prisma.userEntitlement.findMany({ where: { userId, isEnabled: true }, select: { feature: true, expiresAt: true } }),
    prisma.membershipHistory.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.membershipPlan.findMany({ where: { isActive: true }, orderBy: [{ billingCycle: 'asc' }, { priceAmount: 'asc' }] }),
    prisma.premiumAccessRequest.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, reason: true, decisionReason: true, decidedAt: true, createdAt: true, plan: { select: { name: true, slug: true, billingCycle: true } } },
    }),
  ]);

  const now = new Date();
  const membershipActive = Boolean(
    user?.isActive
    && membership
    && membership.status === 'ACTIVE'
    && membership.startsAt <= now
    && (!membership.expiresAt || membership.expiresAt > now),
  );
  const whitelistActive = Boolean(
    user?.isActive
    && whitelist
    && !whitelist.revokedAt
    && whitelist.startsAt <= now
    && (!whitelist.expiresAt || whitelist.expiresAt > now),
  );
  // An admin/promo whitelist grant without a plan is the existing complimentary
  // full-access path. Plan-backed grants use only the plan's configured features.
  const grantedFeatures = membership?.plan
    ? featureArray(membership.plan.features)
    : whitelistActive
      ? [...PREMIUM_FEATURES]
      : [];
  const entitlementFeatures = entitlements
    .filter((item) => !item.expiresAt || item.expiresAt > now)
    .map((item) => item.feature);
  const features = Array.from(new Set([...grantedFeatures, ...entitlementFeatures]));
  const isPremium = membershipActive || whitelistActive;
  const effectiveStatus = !user?.isActive
    ? 'SUSPENDED'
    : isPremium
      ? 'ACTIVE'
      : membership?.status === 'ACTIVE' && membership.expiresAt && membership.expiresAt <= now
        ? 'EXPIRED'
        : membership?.status ?? 'PENDING';

  return {
    isPremium,
    status: effectiveStatus,
    source: membershipActive ? membership?.source : whitelistActive ? 'ADMIN_WHITELIST' : null,
    startsAt: membershipActive ? membership?.startsAt : whitelistActive ? whitelist?.startsAt : null,
    expiresAt: membershipActive ? membership?.expiresAt : whitelistActive ? whitelist?.expiresAt : null,
    plan: membership?.plan ?? null,
    features: isPremium ? features : [],
    history,
    plans: plans.map((plan) => ({
      id: plan.id,
      name: plan.name,
      slug: plan.slug,
      billingCycle: plan.billingCycle,
      priceAmount: plan.priceAmount,
      currency: plan.currency,
      features: featureArray(plan.features),
    })),
    accessRequest,
  };
}

export async function hasPremiumFeature(userId: string, feature: PremiumFeature): Promise<boolean> {
  const snapshot = await getPremiumEntitlementSnapshot(userId);
  return snapshot.isPremium && snapshot.features.includes(feature);
}

/** Persist expiry once and record it in the membership history; effective access already expires by date. */
export async function expirePremiumMemberships(now = new Date()): Promise<number> {
  const due = await prisma.membership.findMany({
    where: { status: 'ACTIVE', expiresAt: { lte: now } },
    select: { id: true, userId: true, source: true, expiresAt: true },
    orderBy: { expiresAt: 'asc' },
    take: 200,
  });
  let expired = 0;
  for (const membership of due) {
    const changed = await prisma.$transaction(async (tx) => {
      const result = await tx.membership.updateMany({
        where: { id: membership.id, status: 'ACTIVE', expiresAt: { lte: now } },
        data: { status: 'EXPIRED' },
      });
      if (result.count !== 1) return false;
      await tx.membershipHistory.create({
        data: {
          membershipId: membership.id,
          userId: membership.userId,
          action: 'EXPIRED',
          source: membership.source,
          reason: 'Membership expiration reached.',
          metadata: { expiresAt: membership.expiresAt?.toISOString() ?? null },
        },
      });
      return true;
    });
    if (changed) expired += 1;
  }
  return expired;
}
