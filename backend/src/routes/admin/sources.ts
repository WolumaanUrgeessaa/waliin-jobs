import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { INGESTION_QUEUE, getQueue } from '../../lib/queues.js';
import { getAdapter } from '../../ingestion/adapters/index.js';
import { safeFetch } from '../../ingestion/httpClient.js';
import { robotsGuard } from '../../ingestion/robots.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';
import { httpUrl } from '../../utils/url.js';
import type { Prisma } from '../../generated/prisma/client.js';

export const adminSourcesRouter = Router();

function uuidOr404(id: string): string {
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (!valid) {
    throw new ApiError(404, 'Not found', 'NOT_FOUND');
  }
  return id;
}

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

// Base field definitions WITHOUT defaults. The PATCH schema is derived from
// this via .partial(): deriving it from the create schema instead would leak
// create-time .default() values into partial updates (Zod 4 .partial() keeps
// inner defaults), silently resetting unspecified fields — e.g. PATCHing only
// { enabled: true } would revert permissionStatus to PENDING_REVIEW.
const sourceFieldsBase = {
  name: z.string().min(1).max(200),
  baseUrl: httpUrl(),
  sourceType: z.enum(sourceTypeValues),
  permissionStatus: z.enum(permissionValues),
  termsUrl: httpUrl().nullish(),
  robotsTxtUrl: httpUrl().nullish(),
  attributionText: z.string().max(500).nullish(),
  notes: z.string().max(4000).nullish(),
  enabled: z.boolean(),
  scheduleMinutes: z.number().int().min(5).max(10080),
  rateLimit: z.number().int().min(1).max(10_000).nullish(),
  integrationConfig: z.record(z.string(), z.unknown()).optional(),
} as const;

const createSourceSchema = z.object({
  ...sourceFieldsBase,
  permissionStatus: z.enum(permissionValues).default('PENDING_REVIEW'),
  enabled: z.boolean().default(false),
  scheduleMinutes: z.number().int().min(5).max(10080).default(360),
});

const patchSourceSchema = z.object(sourceFieldsBase).partial();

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

adminSourcesRouter.get('/:id', async (req, res, next) => {
  try {
    const source = await prisma.jobSource.findUnique({
      where: { id: uuidOr404(req.params.id) },
      select: { ...sourceSelect, integrationConfig: true },
    });
    if (!source) {
      throw new ApiError(404, 'Source not found', 'NOT_FOUND');
    }
    res.json({ data: source });
  } catch (err) {
    next(err);
  }
});

adminSourcesRouter.post('/', async (req, res, next) => {
  try {
    const body = createSourceSchema.parse(req.body);
    const source = await prisma.jobSource.create({
      data: { ...body, integrationConfig: body.integrationConfig as Prisma.InputJsonValue | undefined },
      select: sourceSelect,
    });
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
      where: { id: uuidOr404(req.params.id) },
      data: { ...body, integrationConfig: body.integrationConfig as Prisma.InputJsonValue | undefined },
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
    const source = await prisma.jobSource.findUnique({ where: { id: uuidOr404(req.params.id) } });
    if (!source) {
      throw new ApiError(404, 'Source not found', 'NOT_FOUND');
    }
    const startedAt = Date.now();
    try {
      const adapter = getAdapter(source.sourceType);
      const config = adapter.validateConfig(source.integrationConfig);
      const client = robotsGuard({
        get: (url: string, options?: { headers?: Record<string, string> }) =>
          safeFetch(url, {
            headers: options?.headers,
            minIntervalMs: source.rateLimit && source.rateLimit > 0 ? Math.ceil(60_000 / source.rateLimit) : 1000,
            retries: 0,
          }),
      });
      const result = await adapter.testConnection(source.baseUrl, config, client);
      await writeAuditLog({
        req,
        action: 'source.tested',
        entityType: 'source',
        entityId: source.id,
        safeMetadata: { ok: result.ok },
      });
      res.json({ data: { ...result, durationMs: Date.now() - startedAt } });
    } catch (fetchErr) {
      const message = fetchErr instanceof Error ? fetchErr.message : 'Unknown error';
      res.status(200).json({
        data: { ok: false, message: message.slice(0, 300), durationMs: Date.now() - startedAt },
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
    const source = await prisma.jobSource.findUnique({ where: { id: uuidOr404(req.params.id) } });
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
