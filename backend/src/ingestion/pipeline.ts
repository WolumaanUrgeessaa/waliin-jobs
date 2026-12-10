import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { INGESTION_QUEUE, getQueue } from '../lib/queues.js';
import { slugWithSuffix } from '../utils/slug.js';
import { getAdapter } from './adapters/index.js';
import { findDuplicateCandidates, recordDuplicateCandidates } from './dedupe.js';
import { applyFreshnessAfterRun } from './freshness.js';
import { acquireSourceLock, releaseSourceLock } from './lock.js';
import { contentHashOf } from './normalize.js';
import { safeFetch } from './httpClient.js';
import { robotsGuard } from './robots.js';
import type { NormalizedListing, SafeHttpClient } from './types.js';
import { getSettings, type JobsSettings } from '../services/settings.js';

export interface ImportRunResult {
  status: 'SUCCEEDED' | 'PARTIAL' | 'FAILED';
  fetchedCount: number;
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  duplicateCount: number;
  skippedCount: number;
  errorCount: number;
  summary: string;
}

const MAX_LISTINGS_PER_RUN = 2000;

export function safeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unknown error';
  return raw
    .replace(/\/\/[^@/]+@/g, '//***@')
    .replace(/\?[\w=&%.-]+/g, '?[redacted]')
    .slice(0, 300);
}

function makeHttpClient(sourceRateLimit: number | null): SafeHttpClient {
  const minIntervalMs = sourceRateLimit && sourceRateLimit > 0 ? Math.ceil(60_000 / sourceRateLimit) : 1000;
  return robotsGuard({
    get: (url, options) => safeFetch(url, { headers: options?.headers, minIntervalMs }),
  });
}

async function upsertListing(
  sourceId: string,
  listing: NormalizedListing,
  jobDefaults: JobsSettings,
): Promise<{ outcome: 'created' | 'updated' | 'unchanged'; jobId: string }> {
  const hash = contentHashOf(listing);
  const now = new Date();
  const defaultDeadlineAt = new Date(now.getTime() + jobDefaults.defaultExpirationDays * 24 * 60 * 60 * 1000);

  let existing = null;
  if (listing.sourceExternalId) {
    existing = await prisma.job.findUnique({
      where: { sourceId_sourceExternalId: { sourceId, sourceExternalId: listing.sourceExternalId } },
    });
  }
  if (!existing) {
    existing = await prisma.job.findFirst({
      where: { sourceId, canonicalUrl: listing.canonicalUrl },
    });
  }

  const mappedFields = {
    canonicalUrl: listing.canonicalUrl,
    applyUrl: listing.applyUrl,
    title: listing.title,
    employerName: listing.employerName,
    descriptionText: listing.descriptionText,
    descriptionHtml: listing.descriptionHtml,
    locationText: listing.locationText,
    region: listing.region,
    city: listing.city,
    employmentType: listing.employmentType,
    experienceLevel: listing.experienceLevel,
    salaryMin: listing.salaryMin,
    salaryMax: listing.salaryMax,
    salaryCurrency: listing.salaryCurrency,
    postedAt: listing.postedAt,
    deadlineAt: listing.deadlineAt,
    language: listing.language,
  };

  if (existing) {
    const currentDeadline = listing.deadlineAt ?? existing.deadlineAt;
    const shouldReactivate =
      (existing.status === 'NEEDS_RECHECK' || existing.status === 'EXPIRED') &&
      (!currentDeadline || currentDeadline.getTime() >= now.getTime());
    const reactivation = shouldReactivate ? { status: 'ACTIVE' as const } : {};

    if (existing.contentHash === hash) {
      await prisma.job.update({
        where: { id: existing.id },
        data: { lastSeenAt: now, lastCheckedAt: now, ...reactivation },
      });
      return { outcome: 'unchanged', jobId: existing.id };
    }
    await prisma.job.update({
      where: { id: existing.id },
      data: { ...mappedFields, contentHash: hash, lastSeenAt: now, lastCheckedAt: now, ...reactivation },
    });
    return { outcome: 'updated', jobId: existing.id };
  }

  let created;
  try {
    created = await prisma.job.create({
      data: {
        sourceId,
        sourceExternalId: listing.sourceExternalId,
        slug: slugWithSuffix(listing.title, listing.sourceExternalId ?? listing.canonicalUrl),
        ...mappedFields,
        deadlineAt: listing.deadlineAt ?? defaultDeadlineAt,
        applicationMode: jobDefaults.defaultApplicationMode,
        requiresCv: jobDefaults.defaultRequiresCv,
        requiresApplicationLetter: jobDefaults.defaultRequiresApplicationLetter,
        contentHash: hash,
        status: 'ACTIVE',
        reviewStatus: 'PENDING',
        isDemo: false,
      },
      select: { id: true },
    });
  } catch (err) {
    // Slug (or other) unique collision — retry once with a fresh suffix.
    const code = (err as { code?: string }).code;
    if (code !== 'P2002') throw err;
    created = await prisma.job.create({
      data: {
        sourceId,
        sourceExternalId: listing.sourceExternalId,
        slug: slugWithSuffix(listing.title, `${listing.canonicalUrl}:${Date.now()}`),
        ...mappedFields,
        deadlineAt: listing.deadlineAt ?? defaultDeadlineAt,
        applicationMode: jobDefaults.defaultApplicationMode,
        requiresCv: jobDefaults.defaultRequiresCv,
        requiresApplicationLetter: jobDefaults.defaultRequiresApplicationLetter,
        contentHash: hash,
        status: 'ACTIVE',
        reviewStatus: 'PENDING',
        isDemo: false,
      },
      select: { id: true },
    });
  }

  const candidates = await findDuplicateCandidates(listing, created.id);
  if (candidates.length > 0) {
    await recordDuplicateCandidates(created.id, candidates);
  }
  return { outcome: 'created', jobId: created.id };
}

export async function runImportRun(runId: string): Promise<ImportRunResult> {
  const run = await prisma.importRun.findUnique({ where: { id: runId } });
  if (!run) {
    throw new Error(`Import run ${runId} not found`);
  }
  if (run.status !== 'PENDING') {
    throw new Error(`Import run ${runId} is not PENDING (current: ${run.status})`);
  }
  const source = await prisma.jobSource.findUnique({ where: { id: run.sourceId } });
  if (!source) {
    throw new Error(`Source ${run.sourceId} not found`);
  }

  const runStartedAt = new Date();
  await prisma.importRun.update({ where: { id: run.id }, data: { status: 'RUNNING', startedAt: runStartedAt } });

  const locked = await acquireSourceLock(source.id);
  if (!locked) {
    const summary = 'Another import run is already in progress for this source';
    await prisma.importRun.update({
      where: { id: run.id },
      data: {
        status: 'FAILED',
        finishedAt: new Date(),
        summary,
        errorDetails: { code: 'OVERLAPPING_RUN' },
      },
    });
    throw new Error(summary);
  }

  const counters = {
    fetchedCount: 0,
    createdCount: 0,
    updatedCount: 0,
    unchangedCount: 0,
    duplicateCount: 0,
    skippedCount: 0,
    errorCount: 0,
  };
  const seenJobIds: string[] = [];
  let status: ImportRunResult['status'] = 'SUCCEEDED';
  let summary!: string;

  try {
    const adapter = getAdapter(source.sourceType);
    const config = adapter.validateConfig(source.integrationConfig);
    const client = makeHttpClient(source.rateLimit);
    const rawListings = await adapter.fetchListings(source.baseUrl, config, client);
    const jobDefaults = await getSettings('jobs') as JobsSettings;
    counters.fetchedCount = Math.min(rawListings.length, MAX_LISTINGS_PER_RUN);
    const limited = rawListings.slice(0, MAX_LISTINGS_PER_RUN);

    for (const raw of limited) {
      try {
        const normalized = adapter.normalize(raw, { sourceId: source.id });
        if (!normalized) {
          counters.skippedCount += 1;
          continue;
        }
        const { outcome, jobId } = await upsertListing(source.id, normalized, jobDefaults);
        seenJobIds.push(jobId);
        if (outcome === 'created') {
          counters.createdCount += 1;
        } else if (outcome === 'updated') {
          counters.updatedCount += 1;
        } else {
          counters.unchangedCount += 1;
        }
      } catch (itemErr) {
        counters.errorCount += 1;
        logger.warn(
          { sourceId: source.id, runId: run.id, errorMessage: safeErrorMessage(itemErr) },
          'failed to process listing',
        );
      }
    }

    const freshness = await applyFreshnessAfterRun({
      sourceId: source.id,
      runStartedAt,
      seenJobIds,
    });

    if (counters.errorCount > 0 && counters.createdCount + counters.updatedCount + counters.unchangedCount === 0) {
      status = 'FAILED';
    } else if (counters.errorCount > 0) {
      status = 'PARTIAL';
    }

    summary =
      `Fetched ${counters.fetchedCount}; created ${counters.createdCount}, updated ${counters.updatedCount}, ` +
      `unchanged ${counters.unchangedCount}, skipped ${counters.skippedCount}, errors ${counters.errorCount}; ` +
      `freshness: expired ${freshness.expired}, needsRecheck ${freshness.needsRecheck}`;
  } catch (err) {
    status = 'FAILED';
    const message = safeErrorMessage(err);
    summary = `Import failed: ${message}`;
    logger.error({ sourceId: source.id, runId: run.id, errorMessage: message }, 'import run failed');
  } finally {
    await releaseSourceLock(source.id);
  }

  const finishedAt = new Date();
  await prisma.importRun.update({
    where: { id: run.id },
    data: {
      status,
      finishedAt,
      fetchedCount: counters.fetchedCount,
      createdCount: counters.createdCount,
      updatedCount: counters.updatedCount,
      duplicateCount: counters.duplicateCount,
      skippedCount: counters.skippedCount + counters.unchangedCount,
      errorCount: counters.errorCount,
      summary,
      errorDetails: status === 'SUCCEEDED' ? undefined : { summary },
    },
  });

  await prisma.jobSource.update({
    where: { id: source.id },
    data: {
      lastRunAt: finishedAt,
      ...(status === 'FAILED'
        ? { lastError: summary.slice(0, 500) }
        : { lastSuccessAt: finishedAt, lastError: null }),
    },
  });

  await scheduleNextRun(source.id, status);

  return { status, ...counters, summary };
}

export async function scheduleNextRun(sourceId: string, lastStatus: ImportRunResult['status']): Promise<void> {
  if (!env.JOB_COLLECTION_ENABLED) return;
  const source = await prisma.jobSource.findUnique({ where: { id: sourceId } });
  if (!source || !source.enabled || source.permissionStatus !== 'PERMITTED') return;

  const baseDelayMs = source.scheduleMinutes * 60_000;
  const delayMs =
    lastStatus === 'FAILED' ? Math.min(baseDelayMs * 2, 24 * 60 * 60_000) : baseDelayMs;

  await getQueue(INGESTION_QUEUE).add(
    'ingest-source',
    { sourceId, scheduled: true },
    { delay: delayMs, removeOnComplete: 100, removeOnFail: 500 },
  );
}

export async function runScheduledImport(sourceId: string): Promise<ImportRunResult | null> {
  if (!env.JOB_COLLECTION_ENABLED) {
    logger.info({ sourceId }, 'scheduled import skipped: JOB_COLLECTION_ENABLED is off');
    return null;
  }
  const source = await prisma.jobSource.findUnique({ where: { id: sourceId } });
  if (!source) {
    logger.warn({ sourceId }, 'scheduled import skipped: source not found');
    return null;
  }
  if (!source.enabled || source.permissionStatus !== 'PERMITTED') {
    logger.info(
      { sourceId, enabled: source.enabled, permissionStatus: source.permissionStatus },
      'scheduled import skipped: source not eligible',
    );
    return null;
  }
  const run = await prisma.importRun.create({
    data: { sourceId, status: 'PENDING', triggeredByUserId: null },
    select: { id: true },
  });
  logger.info({ sourceId, runId: run.id }, 'scheduled import run created');
  return runImportRun(run.id);
}
