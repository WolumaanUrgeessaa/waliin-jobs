import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface FreshnessPolicy {
  /** Jobs whose postedAt is older than this and were not re-seen move to NEEDS_RECHECK. */
  maxAgeDays: number;
}

export const DEFAULT_FRESHNESS_POLICY: FreshnessPolicy = { maxAgeDays: 30 };

export function deadlinePassed(deadlineAt: Date | null, now = new Date()): boolean {
  return deadlineAt !== null && deadlineAt.getTime() < now.getTime();
}

export async function applyFreshnessAfterRun(input: {
  sourceId: string;
  runStartedAt: Date;
  seenJobIds: string[];
  policy?: FreshnessPolicy;
}): Promise<{ expired: number; needsRecheck: number }> {
  const policy = input.policy ?? DEFAULT_FRESHNESS_POLICY;
  const now = new Date();

  // 1) Explicit deadline first (never invent dates).
  const expiredResult = await prisma.job.updateMany({
    where: {
      sourceId: input.sourceId,
      deadlineAt: { not: null, lt: now },
      status: { in: ['ACTIVE', 'NEEDS_RECHECK'] },
    },
    data: { status: 'EXPIRED' },
  });

  // 2) Listings missing from a completed source run → NEEDS_RECHECK (no direct removal).
  const missingWhere = {
    sourceId: input.sourceId,
    status: 'ACTIVE' as const,
    lastSeenAt: { lt: input.runStartedAt },
    ...(input.seenJobIds.length > 0 ? { id: { notIn: input.seenJobIds } } : {}),
  };
  const needsRecheckResult = await prisma.job.updateMany({
    where: missingWhere,
    data: { status: 'NEEDS_RECHECK' },
  });

  // 3) Stale NEEDS_RECHECK with old postedAt → EXPIRED after policy window (still not removed).
  const staleExpired = await prisma.job.updateMany({
    where: {
      sourceId: input.sourceId,
      status: 'NEEDS_RECHECK',
      lastSeenAt: { lt: new Date(now.getTime() - policy.maxAgeDays * DAY_MS) },
    },
    data: { status: 'EXPIRED' },
  });

  const result = {
    expired: expiredResult.count + staleExpired.count,
    needsRecheck: needsRecheckResult.count,
  };
  if (result.expired > 0 || result.needsRecheck > 0) {
    logger.info({ sourceId: input.sourceId, ...result }, 'freshness policy applied after import run');
  }
  return result;
}
