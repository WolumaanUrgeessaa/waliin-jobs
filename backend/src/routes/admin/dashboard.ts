import { Router } from 'express';
import { prisma } from '../../lib/prisma.js';

export const adminDashboardRouter = Router();

adminDashboardRouter.get('/', async (_req, res, next) => {
  try {
    const [reviewGroups, statusGroups, sourceCount, enabledCount, failingSources, recentImports, lastImport, freshJobs] =
      await Promise.all([
        prisma.job.groupBy({ by: ['reviewStatus'], _count: { _all: true } }),
        prisma.job.groupBy({ by: ['status'], _count: { _all: true } }),
        prisma.jobSource.count(),
        prisma.jobSource.count({ where: { enabled: true } }),
        prisma.jobSource.findMany({
          where: { enabled: true, lastError: { not: null } },
          select: { id: true, name: true, lastError: true, lastRunAt: true },
          orderBy: { lastRunAt: { sort: 'desc' } },
          take: 10,
        }),
        prisma.importRun.findMany({
          take: 5,
          orderBy: { startedAt: 'desc' },
          include: { source: { select: { id: true, name: true } } },
        }),
        prisma.importRun.findFirst({ where: { finishedAt: { not: null } }, orderBy: { finishedAt: 'desc' } }),
        prisma.job.count({
          where: { status: 'ACTIVE', postedAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        }),
      ]);

    const byReview = Object.fromEntries(reviewGroups.map((g) => [g.reviewStatus, g._count._all]));
    const byStatus = Object.fromEntries(statusGroups.map((g) => [g.status, g._count._all]));

    res.json({
      jobs: {
        pending: byReview.PENDING ?? 0,
        approved: byReview.APPROVED ?? 0,
        rejected: byReview.REJECTED ?? 0,
        flagged: byReview.FLAGGED ?? 0,
        active: byStatus.ACTIVE ?? 0,
        expired: byStatus.EXPIRED ?? 0,
        archived: byStatus.ARCHIVED ?? 0,
        removed: byStatus.REMOVED ?? 0,
      },
      sources: {
        total: sourceCount,
        enabled: enabledCount,
        failing: failingSources.length,
        failingDetails: failingSources,
      },
      recentImports,
      freshness: {
        activePostedLast7Days: freshJobs,
        lastImportAt: lastImport?.finishedAt ?? null,
      },
    });
  } catch (err) {
    next(err);
  }
});
