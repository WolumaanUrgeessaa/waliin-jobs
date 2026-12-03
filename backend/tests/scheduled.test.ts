import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.JOB_COLLECTION_ENABLED = 'true';
});

const { prisma } = await import('../src/lib/prisma.js');
const { runScheduledImport, scheduleNextRun } = await import('../src/ingestion/pipeline.js');
const { getQueue, INGESTION_QUEUE } = await import('../src/lib/queues.js');
const { SourceType, PermissionStatus } = await import('../src/generated/prisma/client.js');

const createdSourceIds: string[] = [];
const createdJobIds: string[] = [];

async function cleanupScheduledJobs(sourceIds: string[]): Promise<void> {
  const queue = getQueue(INGESTION_QUEUE);
  const delayed = await queue.getDelayed();
  for (const job of delayed) {
    const data = job.data as { sourceId?: string; scheduled?: boolean };
    if (data.scheduled && data.sourceId && sourceIds.includes(data.sourceId)) {
      await job.remove().catch(() => undefined);
    }
  }
}

beforeAll(() => {
  // env gate pre-set via vi.hoisted before config/env loads
});

afterAll(async () => {
  const sourceIds = [...createdSourceIds];
  await cleanupScheduledJobs(sourceIds);
  const jobs = await prisma.job.findMany({
    where: { sourceId: { in: sourceIds } },
    select: { id: true },
  });
  await prisma.job.deleteMany({ where: { id: { in: [...createdJobIds, ...jobs.map((j) => j.id)] } } });
  await prisma.importRun.deleteMany({ where: { sourceId: { in: sourceIds } } });
  await prisma.jobSource.deleteMany({ where: { id: { in: sourceIds } } });
});

describe('runScheduledImport gates', () => {
  it('returns null for an unknown source', async () => {
    const result = await runScheduledImport(randomUUID());
    expect(result).toBeNull();
  });

  it('returns null for a disabled source', async () => {
    const source = await prisma.jobSource.create({
      data: {
        name: `sched-disabled-${randomUUID()}`,
        baseUrl: 'https://example.test/disabled',
        sourceType: SourceType.MANUAL,
        permissionStatus: PermissionStatus.PERMITTED,
        enabled: false,
      },
    });
    createdSourceIds.push(source.id);
    expect(await runScheduledImport(source.id)).toBeNull();
  });

  it('returns null for an enabled source without permission', async () => {
    const source = await prisma.jobSource.create({
      data: {
        name: `sched-unpermitted-${randomUUID()}`,
        baseUrl: 'https://example.test/unpermitted',
        sourceType: SourceType.MANUAL,
        permissionStatus: PermissionStatus.PENDING_REVIEW,
        enabled: true,
      },
    });
    createdSourceIds.push(source.id);
    expect(await runScheduledImport(source.id)).toBeNull();
  });

  it('does not create an ImportRun when the gate rejects the source', async () => {
    const before = await prisma.importRun.count({
      where: { sourceId: { in: createdSourceIds } },
    });
    const source = await prisma.jobSource.create({
      data: {
        name: `sched-pending-${randomUUID()}`,
        baseUrl: 'https://example.test/pending',
        sourceType: SourceType.MANUAL,
        permissionStatus: PermissionStatus.PENDING_REVIEW,
        enabled: true,
      },
    });
    createdSourceIds.push(source.id);
    expect(await runScheduledImport(source.id)).toBeNull();
    const after = await prisma.importRun.count({
      where: { sourceId: { in: createdSourceIds } },
    });
    expect(after).toBe(before);
  });
});

describe('runScheduledImport happy path (MANUAL adapter, no network)', () => {
  it('creates a PENDING ImportRun and executes it end-to-end', async () => {
    const externalUrl = `https://example.test/jobs/scheduled-${randomUUID()}`;
    const source = await prisma.jobSource.create({
      data: {
        name: `sched-eligible-${randomUUID()}`,
        baseUrl: 'https://example.test/eligible',
        sourceType: SourceType.MANUAL,
        permissionStatus: PermissionStatus.PERMITTED,
        enabled: true,
        scheduleMinutes: 360,
        integrationConfig: {
          listings: [{ title: 'Scheduled Test Job', url: externalUrl, employer: 'Scheduled Employer' }],
        },
      },
    });
    createdSourceIds.push(source.id);

    const result = await runScheduledImport(source.id);
    expect(result).not.toBeNull();
    expect(result?.status).toBe('SUCCEEDED');
    expect(result?.createdCount).toBe(1);

    const run = await prisma.importRun.findFirst({
      where: { sourceId: source.id },
      orderBy: { finishedAt: 'desc' },
    });
    expect(run).not.toBeNull();
    expect(run?.status).toBe('SUCCEEDED');
    expect(run?.triggeredByUserId).toBeNull();

    const job = await prisma.job.findFirst({ where: { sourceId: source.id, canonicalUrl: externalUrl } });
    expect(job).not.toBeNull();
    expect(job?.reviewStatus).toBe('PENDING');
    if (job) createdJobIds.push(job.id);

    // completion of the run re-armed the chain: a delayed scheduled job exists without runId
    const queue = getQueue(INGESTION_QUEUE);
    const delayed = await queue.getDelayed();
    const chained = delayed.find((j) => {
      const data = j.data as { sourceId?: string; scheduled?: boolean; runId?: string };
      return data.sourceId === source.id && data.scheduled === true && !data.runId;
    });
    expect(chained).toBeTruthy();
  });
});

describe('scheduleNextRun', () => {
  it('does not arm a chain for an ineligible source', async () => {
    const source = await prisma.jobSource.create({
      data: {
        name: `sched-chain-${randomUUID()}`,
        baseUrl: 'https://example.test/chain',
        sourceType: SourceType.MANUAL,
        permissionStatus: PermissionStatus.PENDING_REVIEW,
        enabled: false,
      },
    });
    createdSourceIds.push(source.id);

    await scheduleNextRun(source.id, 'SUCCEEDED');
    const queue = getQueue(INGESTION_QUEUE);
    const delayed = await queue.getDelayed();
    const found = delayed.find((j) => (j.data as { sourceId?: string }).sourceId === source.id);
    expect(found).toBeUndefined();
  });

  it('arms a delayed scheduled job (no runId) for an eligible source', async () => {
    const source = await prisma.jobSource.create({
      data: {
        name: `sched-chain-ok-${randomUUID()}`,
        baseUrl: 'https://example.test/chain-ok',
        sourceType: SourceType.MANUAL,
        permissionStatus: PermissionStatus.PERMITTED,
        enabled: true,
        scheduleMinutes: 360,
      },
    });
    createdSourceIds.push(source.id);

    await scheduleNextRun(source.id, 'SUCCEEDED');
    const queue = getQueue(INGESTION_QUEUE);
    const delayed = await queue.getDelayed();
    const armed = delayed.find((j) => {
      const data = j.data as { sourceId?: string; scheduled?: boolean; runId?: string };
      return data.sourceId === source.id && data.scheduled === true && !data.runId;
    });
    expect(armed).toBeTruthy();
    if (armed) {
      await armed.remove().catch(() => undefined);
    }
  });
});
