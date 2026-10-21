import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { INGESTION_QUEUE, getQueue } from '../../lib/queues.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminSourcesRouter = Router();

const sourceTypeValues = ['API', 'RSS', 'CSV', 'HTML', 'MANUAL'] as const;
const permissionValues = ['PENDING_REVIEW', 'PERMITTED', 'DENIED'] as const;

const sourceSelect = {
  id: true,
  name: true,
  baseUrl: true,
  sourceType: true,
  permissionStatus: true,
  termsUrl: true,
  robotsTxtUrl: true,
  attributionText: true,
  notes: true,
  enabled: true,
  scheduleMinutes: true,
  rateLimit: true,
  lastRunAt: true,
  lastSuccessAt: true,
  lastError: true,
  createdAt: true,
  updatedAt: true,
} as const;

const createSourceSchema = z.object({
  name: z.string().min(1).max(200),
  baseUrl: z.url().max(2000),
  sourceType: z.enum(sourceTypeValues),
  permissionStatus: z.enum(permissionValues).default('PENDING_REVIEW'),
  termsUrl: z.url().max(2000).nullish(),
  robotsTxtUrl: z.url().max(2000).nullish(),
  attributionText: z.string().max(500).nullish(),
  notes: z.string().max(4000).nullish(),
  enabled: z.boolean().default(false),
  scheduleMinutes: z.number().int().min(5).max(10080).default(360),
  rateLimit: z.number().int().min(1).max(10_000).nullish(),
});

const patchSourceSchema = createSourceSchema.partial();

adminSourcesRouter.get('/', async (_req, res, next) => {
  try {
    const [sources, jobCounts] = await Promise.all([
      prisma.jobSource.findMany({ select: sourceSelect, orderBy: { name: 'asc' } }),
      prisma.job.groupBy({ by: ['sourceId'], _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(jobCounts.map((g) => [g.sourceId, g._count._all]));
    res.json({ data: sources.map((s) => ({ ...s, jobCount: counts[s.id] ?? 0 })) });
  } catch (err) {
    next(err);
  }
});

adminSourcesRouter.post('/', async (req, res, next) => {
  try {
    const body = createSourceSchema.parse(req.body);
    const source = await prisma.jobSource.create({ data: body, select: sourceSelect });
    await writeAuditLog({ req, action: 'source.created', entityType: 'source', entityId: source.id, safeMetadata: { name: source.name } });
    res.status(201).json({ data: source });
  } catch (err) {
    next(err);
  }
});

adminSourcesRouter.patch('/:id', async (req, res, next) => {
  try {
    const body = patchSourceSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new ApiError(400, 'No fields to update', 'BAD_REQUEST');
    }
    const source = await prisma.jobSource.update({
      where: { id: req.params.id },
      data: body,
      select: sourceSelect,
    });
    await writeAuditLog({
      req,
      action: 'source.updated',
      entityType: 'source',
      entityId: source.id,
      safeMetadata: { fields: Object.keys(body) },
    });
    res.json({ data: source });
  } catch (err) {
    next(err);
  }
});

adminSourcesRouter.post('/:id/test', async (req, res, next) => {
  try {
    const source = await prisma.jobSource.findUnique({ where: { id: req.params.id } });
    if (!source) {
      throw new ApiError(404, 'Source not found', 'NOT_FOUND');
    }
    const startedAt = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const response = await fetch(source.baseUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'user-agent': 'WaliinJobs-SourceCheck/1.0' },
      });
      clearTimeout(timer);
      const result = {
        ok: response.ok,
        statusCode: response.status,
        durationMs: Date.now() - startedAt,
        finalUrl: response.url,
      };
      await writeAuditLog({
        req,
        action: 'source.tested',
        entityType: 'source',
        entityId: source.id,
        safeMetadata: { ok: result.ok, statusCode: result.statusCode },
      });
      res.json({ data: result });
    } catch (fetchErr) {
      const message = fetchErr instanceof Error ? fetchErr.message : 'Unknown fetch error';
      res.status(200).json({
        data: { ok: false, statusCode: null, durationMs: Date.now() - startedAt, error: message.slice(0, 500) },
      });
    }
  } catch (err) {
    next(err);
  }
});

const runSchema = z.object({}).optional();

adminSourcesRouter.post('/:id/run', async (req, res, next) => {
  try {
    runSchema.parse(req.body ?? {});
    const source = await prisma.jobSource.findUnique({ where: { id: req.params.id } });
    if (!source) {
      throw new ApiError(404, 'Source not found', 'NOT_FOUND');
    }
    if (!source.enabled) {
      throw new ApiError(400, 'Source is disabled; enable it before running', 'SOURCE_DISABLED');
    }
    if (source.permissionStatus !== 'PERMITTED') {
      throw new ApiError(400, 'Source permission must be PERMITTED before running', 'SOURCE_NOT_PERMITTED');
    }
    const run = await prisma.importRun.create({
      data: {
        sourceId: source.id,
        status: 'PENDING',
        triggeredByUserId: req.user?.id ?? null,
      },
    });
    if (env.JOB_COLLECTION_ENABLED) {
      await getQueue(INGESTION_QUEUE).add('ingest-source', { sourceId: source.id, runId: run.id });
    }
    await writeAuditLog({
      req,
      action: 'source.run_triggered',
      entityType: 'import_run',
      entityId: run.id,
      safeMetadata: { sourceId: source.id, queued: env.JOB_COLLECTION_ENABLED },
    });
    res.status(202).json({
      data: { runId: run.id, queued: env.JOB_COLLECTION_ENABLED },
      message: env.JOB_COLLECTION_ENABLED
        ? 'Import run queued'
        : 'Import run recorded but not queued (JOB_COLLECTION_ENABLED=false)',
    });
  } catch (err) {
    next(err);
  }
});
