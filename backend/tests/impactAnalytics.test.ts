import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({ prismaMock: {
  user: { count: vi.fn() }, candidateProfile: { count: vi.fn() }, jobApplication: { count: vi.fn(), groupBy: vi.fn(), findMany: vi.fn() },
  employmentOutcome: { count: vi.fn(), findMany: vi.fn() }, systemSetting: { findUnique: vi.fn() },
} }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: prismaMock }));

import { getImpactAnalytics, getPublicImpactSummary } from '../src/services/impactAnalytics.js';

function defaults() {
  prismaMock.user.count.mockResolvedValue(20);
  prismaMock.candidateProfile.count.mockResolvedValue(12);
  prismaMock.jobApplication.count.mockResolvedValue(15);
  prismaMock.jobApplication.groupBy.mockResolvedValue([{ status: 'SUBMITTED', _count: { _all: 15 } }]);
  prismaMock.jobApplication.findMany.mockResolvedValue(Array.from({ length: 10 }, (_, i) => ({ profileId: `profile-${i}` })));
  prismaMock.employmentOutcome.count.mockResolvedValue(6);
  prismaMock.employmentOutcome.findMany.mockResolvedValue(Array.from({ length: 5 }, (_, i) => ({ profileId: `hired-${i}` })));
  prismaMock.systemSetting.findUnique.mockResolvedValue(null);
}

describe('impact analytics', () => {
  beforeEach(() => { vi.clearAllMocks(); defaults(); });

  it('calculates candidate and placement counts separately with documented zero-safe rates', async () => {
    const report = await getImpactAnalytics();
    expect(report.metrics.verifiedHiredCandidates.value).toBe(5);
    expect(report.metrics.verifiedPlacements.value).toBe(6);
    expect(report.metrics.employmentSuccessRate).toBe(0.25);
    expect(report.metrics.applicationToHireRate).toBe(0.5);
  });

  it('suppresses small public cohorts and excludes detailed application counts', async () => {
    prismaMock.employmentOutcome.findMany.mockResolvedValue([{ profileId: 'only-one' }]);
    prismaMock.employmentOutcome.count.mockResolvedValue(1);
    const summary = await getPublicImpactSummary();
    expect(summary.metrics.verifiedHiredCandidates).toEqual({ value: null, suppressed: true });
    expect(summary.metrics.employmentSuccessRate).toBeNull();
    expect(summary).not.toHaveProperty('applicationStatusCounts');
  });

  it('uses a configured privacy floor and handles empty denominators', async () => {
    prismaMock.systemSetting.findUnique.mockResolvedValue({ value: { publicMinimumCount: 9 } });
    prismaMock.user.count.mockResolvedValue(0);
    prismaMock.employmentOutcome.findMany.mockResolvedValue([]);
    const report = await getImpactAnalytics();
    expect(report.publicMinimumCount).toBe(9);
    expect(report.metrics.employmentSuccessRate).toBeNull();
    expect(report.metrics.applicationToHireRate).toBeNull();
  });
});
