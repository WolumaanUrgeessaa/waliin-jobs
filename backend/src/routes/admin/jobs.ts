import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';
import { httpUrl } from '../../utils/url.js';
import { createPublicationsForJob } from '../../telegram/publish.js';
import { isPublishingEnabledAtRuntime } from '../../telegram/client.js';
import { logger } from '../../lib/logger.js';

export const adminJobsRouter = Router();

const employmentValues = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY', 'VOLUNTEER', 'UNKNOWN'] as const;
const experienceValues = ['ENTRY', 'MID', 'SENIOR', 'EXECUTIVE', 'NOT_SPECIFIED'] as const;
const jobStatusValues = ['ACTIVE', 'EXPIRED', 'ARCHIVED', 'REMOVED', 'NEEDS_RECHECK'] as const;
const reviewValues = ['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'] as const;

const listQuerySchema = z.object({
  reviewStatus: z.enum(reviewValues).optional(),
  status: z.enum(jobStatusValues).optional(),
  sourceId: z.uuid().optional(),
  q: z.string().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const patchJobSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  employerName: z.string().max(300).nullish(),
  descriptionText: z.string().max(50_000).nullish(),
  locationText: z.string().max(300).nullish(),
  region: z.string().max(120).nullish(),
  city: z.string().max(120).nullish(),
  locationId: z.uuid().nullish(),
  categoryId: z.uuid().nullish(),
  employmentType: z.enum(employmentValues).optional(),
  experienceLevel: z.enum(experienceValues).optional(),
  salaryMin: z.number().int().min(0).nullish(),
  salaryMax: z.number().int().min(0).nullish(),
  salaryCurrency: z.string().max(10).nullish(),
  postedAt: z.coerce.date().nullish(),
  deadlineAt: z.coerce.date().nullish(),
  applyUrl: httpUrl().nullish(),
  applicationMode: z.enum(['DIRECT', 'EXTERNAL', 'BOTH']).optional(),
  applicationEmail: z.string().email().max(320).nullish(),
  applicationInstructions: z.string().max(4000).nullish(),
  requiresCv: z.boolean().optional(),
  requiresApplicationLetter: z.boolean().optional(),
  canonicalUrl: httpUrl().optional(),
  language: z.string().max(10).optional(),
  status: z.enum(jobStatusValues).optional(),
});

const rejectSchema = z.object({ reason: z.string().max(1000).optional() });
const mergeSchema = z.object({ primaryJobId: z.uuid() });
const bulkSchema = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'ids must be unique'),
  reason: z.string().max(1000).optional(),
});

interface BulkResult {
  id: string;
  result: 'approved' | 'rejected' | 'skipped';
  reason?: string;
}

const jobSelect = {
  id: true,
  slug: true,
  title: true,
  employerName: true,
  locationText: true,
  region: true,
  city: true,
  employmentType: true,
  experienceLevel: true,
  salaryMin: true,
  salaryMax: true,
  salaryCurrency: true,
  postedAt: true,
  deadlineAt: true,
  status: true,
  reviewStatus: true,
  canonicalUrl: true,
  applyUrl: true,
  applicationMode: true,
  applicationEmail: true,
  applicationInstructions: true,
  requiresCv: true,
  requiresApplicationLetter: true,
  isDemo: true,
  createdAt: true,
  updatedAt: true,
  source: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, slug: true } },
  location: { select: { id: true, name: true, slug: true } },
} as const;

adminJobsRouter.get('/', async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const where = {
      ...(query.reviewStatus ? { reviewStatus: query.reviewStatus } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.sourceId ? { sourceId: query.sourceId } : {}),
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' as const } } : {}),
    };
    const [total, data] = await Promise.all([
      prisma.job.count({ where }),
      prisma.job.findMany({
        where,
        select: jobSelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    res.json({ data, meta: { total, page: query.page, pageSize: query.pageSize } });
  } catch (err) {
    next(err);
  }
});

adminJobsRouter.post('/bulk-approve', async (req, res, next) => {
  try {
    const body = bulkSchema.parse(req.body);
    const existing = await prisma.job.findMany({
      where: { id: { in: body.ids } },
      select: { id: true, reviewStatus: true },
    });
    const byId = new Map(existing.map((j) => [j.id, j]));
    const decisions = new Map<string, BulkResult>();
    const toApprove: string[] = [];
    for (const id of body.ids) {
      const job = byId.get(id);
      if (!job) {
        decisions.set(id, { id, result: 'skipped', reason: 'not_found' });
      } else if (job.reviewStatus === 'APPROVED') {
        decisions.set(id, { id, result: 'skipped', reason: 'already_approved' });
      } else if (job.reviewStatus === 'REJECTED') {
        decisions.set(id, { id, result: 'skipped', reason: 'rejected_requires_manual_review' });
      } else {
        toApprove.push(id);
      }
    }
    if (toApprove.length > 0) {
      await prisma.job.updateMany({ where: { id: { in: toApprove } }, data: { reviewStatus: 'APPROVED' } });
      for (const id of toApprove) {
        decisions.set(id, { id, result: 'approved' });
        if (isPublishingEnabledAtRuntime()) {
          try {
            const pubResult = await createPublicationsForJob(id);
            logger.info(
              { jobId: id, created: pubResult.created.length, queued: pubResult.queued.length },
              'telegram publications considered on bulk approval',
            );
          } catch (err) {
            logger.warn(
              { err: { message: err instanceof Error ? err.message : String(err) }, jobId: id },
              'telegram publication creation failed on bulk approval',
            );
          }
        }
      }
    }
    const results: BulkResult[] = body.ids.map(
      (id) => decisions.get(id) ?? { id, result: 'skipped' as const, reason: 'not_found' },
    );
    const approved = results.filter((r) => r.result === 'approved').length;
    const skipped = results.length - approved;
    await writeAuditLog({
      req,
      action: 'job.bulk_approved',
      entityType: 'job',
      safeMetadata: { requested: body.ids.length, approved, skipped, ids: body.ids },
    });
    res.json({ data: { requested: body.ids.length, approved, skipped, results } });
  } catch (err) {
    next(err);
  }
});

adminJobsRouter.post('/bulk-reject', async (req, res, next) => {
  try {
    const body = bulkSchema.parse(req.body);
    const existing = await prisma.job.findMany({
      where: { id: { in: body.ids } },
      select: { id: true, reviewStatus: true },
    });
    const byId = new Map(existing.map((j) => [j.id, j]));
    const decisions = new Map<string, BulkResult>();
    const toReject: string[] = [];
    for (const id of body.ids) {
      const job = byId.get(id);
      if (!job) {
        decisions.set(id, { id, result: 'skipped', reason: 'not_found' });
      } else if (job.reviewStatus === 'REJECTED') {
        decisions.set(id, { id, result: 'skipped', reason: 'already_rejected' });
      } else {
        toReject.push(id);
      }
    }
    if (toReject.length > 0) {
      await prisma.job.updateMany({ where: { id: { in: toReject } }, data: { reviewStatus: 'REJECTED' } });
      for (const id of toReject) {
        decisions.set(id, { id, result: 'rejected' });
      }
    }
    const results: BulkResult[] = body.ids.map(
      (id) => decisions.get(id) ?? { id, result: 'skipped' as const, reason: 'not_found' },
    );
    const rejected = results.filter((r) => r.result === 'rejected').length;
    const skipped = results.length - rejected;
    await writeAuditLog({
      req,
      action: 'job.bulk_rejected',
      entityType: 'job',
      safeMetadata: {
        requested: body.ids.length,
        rejected,
        skipped,
        ids: body.ids,
        ...(body.reason ? { reason: body.reason } : {}),
      },
    });
    res.json({ data: { requested: body.ids.length, rejected, skipped, results } });
  } catch (err) {
    next(err);
  }
});

adminJobsRouter.get('/:id', async (req, res, next) => {
  try {
    const job = await prisma.job.findUnique({ where: { id: req.params.id }, select: { ...jobSelect, descriptionText: true, language: true, contentHash: true } });
    if (!job) {
      throw new ApiError(404, 'Job not found', 'NOT_FOUND');
    }
    res.json({ data: job });
  } catch (err) {
    next(err);
  }
});

adminJobsRouter.patch('/:id', async (req, res, next) => {
  try {
    const body = patchJobSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new ApiError(400, 'No fields to update', 'BAD_REQUEST');
    }
    const job = await prisma.job.update({
      where: { id: req.params.id },
      data: {
        ...body,
        employerName: body.employerName === undefined ? undefined : body.employerName,
      },
      select: jobSelect,
    });
    await writeAuditLog({
      req,
      action: 'job.updated',
      entityType: 'job',
      entityId: job.id,
      safeMetadata: { fields: Object.keys(body) },
    });
    res.json({ data: job });
  } catch (err) {
    next(err);
  }
});

adminJobsRouter.post('/:id/approve', async (req, res, next) => {
  try {
    const existing = await prisma.job.findUnique({ where: { id: req.params.id }, select: { id: true, reviewStatus: true } });
    if (!existing) {
      throw new ApiError(404, 'Job not found', 'NOT_FOUND');
    }
    if (existing.reviewStatus === 'APPROVED') {
      throw new ApiError(409, 'Job is already approved', 'ALREADY_APPROVED');
    }
    if (existing.reviewStatus === 'REJECTED') {
      throw new ApiError(409, 'Rejected jobs cannot be approved directly; update review status via merge or re-import', 'INVALID_TRANSITION');
    }
    const job = await prisma.job.update({
      where: { id: existing.id },
      data: { reviewStatus: 'APPROVED' },
      select: jobSelect,
    });
    await writeAuditLog({ req, action: 'job.approved', entityType: 'job', entityId: job.id });
    if (isPublishingEnabledAtRuntime()) {
      try {
        const pubResult = await createPublicationsForJob(job.id);
        logger.info(
          { jobId: job.id, created: pubResult.created.length, queued: pubResult.queued.length },
          'telegram publications considered on approval',
        );
      } catch (err) {
        logger.warn({ err: { message: err instanceof Error ? err.message : String(err) }, jobId: job.id }, 'telegram publication creation failed on approval');
      }
    }
    res.json({ data: job });
  } catch (err) {
    next(err);
  }
});

adminJobsRouter.post('/:id/reject', async (req, res, next) => {
  try {
    const body = rejectSchema.parse(req.body ?? {});
    const existing = await prisma.job.findUnique({ where: { id: req.params.id }, select: { id: true, reviewStatus: true } });
    if (!existing) {
      throw new ApiError(404, 'Job not found', 'NOT_FOUND');
    }
    if (existing.reviewStatus === 'REJECTED') {
      throw new ApiError(409, 'Job is already rejected', 'ALREADY_REJECTED');
    }
    const job = await prisma.job.update({
      where: { id: existing.id },
      data: { reviewStatus: 'REJECTED' },
      select: jobSelect,
    });
    await writeAuditLog({
      req,
      action: 'job.rejected',
      entityType: 'job',
      entityId: job.id,
      safeMetadata: body.reason ? { reason: body.reason } : undefined,
    });
    res.json({ data: job });
  } catch (err) {
    next(err);
  }
});

adminJobsRouter.post('/:id/merge', async (req, res, next) => {
  try {
    const body = mergeSchema.parse(req.body);
    const secondaryId = req.params.id;
    if (body.primaryJobId === secondaryId) {
      throw new ApiError(400, 'A job cannot be merged into itself', 'BAD_REQUEST');
    }
    const [primary, secondary] = await Promise.all([
      prisma.job.findUnique({ where: { id: body.primaryJobId }, select: { id: true } }),
      prisma.job.findUnique({ where: { id: secondaryId }, select: { id: true } }),
    ]);
    if (!primary || !secondary) {
      throw new ApiError(404, 'Primary or secondary job not found', 'NOT_FOUND');
    }
    const result = await prisma.$transaction(async (tx) => {
      const candidate = await tx.jobDuplicateCandidate.upsert({
        where: { jobId_possibleDuplicateJobId: { jobId: primary.id, possibleDuplicateJobId: secondary.id } },
        create: {
          jobId: primary.id,
          possibleDuplicateJobId: secondary.id,
          score: 1,
          reason: 'manual_merge',
          status: 'MERGED',
          reviewedByUserId: req.user?.id ?? null,
          reviewedAt: new Date(),
        },
        update: {
          status: 'MERGED',
          reviewedByUserId: req.user?.id ?? null,
          reviewedAt: new Date(),
        },
      });
      const secondaryJob = await tx.job.update({
        where: { id: secondary.id },
        data: { status: 'ARCHIVED' },
        select: jobSelect,
      });
      return { candidate, secondaryJob };
    });
    await writeAuditLog({
      req,
      action: 'job.merged',
      entityType: 'job',
      entityId: secondary.id,
      safeMetadata: { primaryJobId: primary.id, duplicateCandidateId: result.candidate.id },
    });
    res.json({ data: { secondaryJob: result.secondaryJob, duplicateCandidateId: result.candidate.id } });
  } catch (err) {
    next(err);
  }
});
