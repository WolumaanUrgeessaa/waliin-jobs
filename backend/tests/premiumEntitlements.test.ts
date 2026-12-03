import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    user: { findUnique: vi.fn() },
    membership: { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
    premiumWhitelist: { findUnique: vi.fn() },
    userEntitlement: { findMany: vi.fn() },
    membershipHistory: { findMany: vi.fn() },
    membershipPlan: { findMany: vi.fn() },
    premiumAccessRequest: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock('../src/lib/prisma.js', () => ({ prisma: prismaMock }));

import { expirePremiumMemberships, getPremiumEntitlementSnapshot, hasPremiumFeature } from '../src/services/premiumEntitlements.js';

const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
const past = new Date(Date.now() - 24 * 60 * 60 * 1000);

function defaults() {
  prismaMock.user.findUnique.mockResolvedValue({ id: 'candidate-1', isActive: true });
  prismaMock.membership.findUnique.mockResolvedValue(null);
  prismaMock.membership.findMany.mockResolvedValue([]);
  prismaMock.membership.updateMany.mockResolvedValue({ count: 1 });
  prismaMock.premiumWhitelist.findUnique.mockResolvedValue(null);
  prismaMock.userEntitlement.findMany.mockResolvedValue([]);
  prismaMock.membershipHistory.findMany.mockResolvedValue([]);
  prismaMock.membershipPlan.findMany.mockResolvedValue([]);
  prismaMock.premiumAccessRequest.findFirst.mockResolvedValue(null);
}

describe('premium entitlement snapshot', () => {
  beforeEach(defaults);

  it('reports an expired active membership as EXPIRED and removes access', async () => {
    prismaMock.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', startsAt: past, expiresAt: past, source: 'PROMOTIONAL', plan: null,
    });

    const snapshot = await getPremiumEntitlementSnapshot('candidate-1');

    expect(snapshot.isPremium).toBe(false);
    expect(snapshot.status).toBe('EXPIRED');
    expect(snapshot.features).toEqual([]);
  });

  it('disables membership and whitelist access for an inactive account', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'candidate-1', isActive: false });
    prismaMock.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', startsAt: past, expiresAt: future, source: 'ADMIN_WHITELIST', plan: null,
    });
    prismaMock.premiumWhitelist.findUnique.mockResolvedValue({ startsAt: past, expiresAt: future, revokedAt: null });

    const snapshot = await getPremiumEntitlementSnapshot('candidate-1');

    expect(snapshot.isPremium).toBe(false);
    expect(snapshot.status).toBe('SUSPENDED');
    expect(snapshot.features).toEqual([]);
  });

  it('grants the defined complimentary feature set to an active planless whitelist', async () => {
    prismaMock.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', startsAt: past, expiresAt: future, source: 'ADMIN_WHITELIST', plan: null,
    });
    prismaMock.premiumWhitelist.findUnique.mockResolvedValue({ startsAt: past, expiresAt: future, revokedAt: null });

    expect(await hasPremiumFeature('candidate-1', 'ai_career_assistant')).toBe(true);
  });

  it('limits plan grants to known configured features', async () => {
    prismaMock.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', startsAt: past, expiresAt: future, source: 'PROMOTIONAL',
      plan: { name: 'Focused', slug: 'focused', billingCycle: 'MONTHLY', priceAmount: 0, currency: 'ETB', features: ['advanced_job_matching', 'made_up_feature'] },
    });

    const snapshot = await getPremiumEntitlementSnapshot('candidate-1');

    expect(snapshot.features).toEqual(['advanced_job_matching']);
  });

  it('checks each requested feature against the configured plan grant', async () => {
    prismaMock.membership.findUnique.mockResolvedValue({
      status: 'ACTIVE', startsAt: past, expiresAt: future, source: 'PROMOTIONAL',
      plan: { name: 'Focused', slug: 'focused', billingCycle: 'MONTHLY', priceAmount: 0, currency: 'ETB', features: ['advanced_job_matching'] },
    });

    expect(await hasPremiumFeature('candidate-1', 'advanced_job_matching')).toBe(true);
    expect(await hasPremiumFeature('candidate-1', 'ai_career_assistant')).toBe(false);
  });

  it('expires memberships once and writes a history row in the same transaction', async () => {
    const expiresAt = new Date('2026-11-01T00:00:00.000Z');
    const historyCreate = vi.fn().mockResolvedValue({});
    const membershipUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    prismaMock.membership.findMany.mockResolvedValue([{ id: 'membership-1', userId: 'candidate-1', source: 'PROMOTIONAL', expiresAt }]);
    prismaMock.$transaction.mockImplementation(async (callback) => callback({
      membership: { updateMany: membershipUpdateMany },
      membershipHistory: { create: historyCreate },
    }));

    expect(await expirePremiumMemberships(new Date('2026-11-28T12:00:00.000Z'))).toBe(1);
    expect(membershipUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'membership-1', status: 'ACTIVE', expiresAt: { lte: new Date('2026-11-28T12:00:00.000Z') } },
      data: { status: 'EXPIRED' },
    }));
    expect(historyCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'EXPIRED', userId: 'candidate-1' }) }));
  });
});
