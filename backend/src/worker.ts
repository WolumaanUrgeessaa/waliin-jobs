import { Worker } from 'bullmq';
import type { Job } from 'bullmq';
import { logger } from './lib/logger.js';
import {
  INGESTION_QUEUE,
  TELEGRAM_QUEUE,
  closeQueues,
  getQueueConnection,
} from './lib/queues.js';
import { closePrisma } from './lib/prisma.js';
import { runImportRun } from './ingestion/pipeline.js';
import { markPublicationFailedAfterRetries, processPublication } from './telegram/publish.js';

const workers: Worker[] = [];

const ingestionWorker = new Worker(
  INGESTION_QUEUE,
  async (job: Job<{ sourceId?: string; runId?: string }>) => {
    const runId = job.data.runId;
    if (!runId) {
      logger.warn({ jobId: job.id }, 'ingestion job missing runId; skipping');
      return { ok: false, skipped: true };
    }
    const result = await runImportRun(runId);
    logger.info(
      { jobId: job.id, runId, status: result.status, created: result.createdCount, updated: result.updatedCount },
      'ingestion run finished',
    );
    return result;
  },
  { connection: getQueueConnection(), concurrency: 1 },
);

const TELEGRAM_MAX_ATTEMPTS = 4;

const telegramWorker = new Worker(
  TELEGRAM_QUEUE,
  async (job: Job<{ publicationId: string }>) => {
    const publicationId = job.data.publicationId;
    if (!publicationId) {
      logger.warn({ jobId: job.id }, 'telegram job missing publicationId; skipping');
      return { ok: false, skipped: true };
    }
    const result = await processPublication(publicationId);
    logger.info({ jobId: job.id, publicationId, status: result.status }, 'telegram publish attempt finished');
    return result;
  },
  {
    connection: getQueueConnection(),
    concurrency: 2,
    settings: {
      backoffStrategy: (attemptsMade: number) => {
        const base = Math.min(60_000, 2_000 * 2 ** (attemptsMade - 1));
        return base + Math.floor(Math.random() * 1_000);
      },
    },
  },
);

telegramWorker.on('failed', (job, err) => {
  if (!job) return;
  const attemptsAllowed = job.opts?.attempts ?? TELEGRAM_MAX_ATTEMPTS;
  if (job.attemptsMade >= attemptsAllowed) {
    const publicationId = (job.data as { publicationId?: string } | undefined)?.publicationId;
    if (publicationId) {
      void markPublicationFailedAfterRetries(publicationId)
        .then(() => {
          logger.warn({ publicationId, errorCode: err?.name }, 'telegram publication marked FAILED after retries');
        })
        .catch(() => undefined);
    }
  }
});

workers.push(ingestionWorker, telegramWorker);

for (const worker of workers) {
  worker.on('failed', (job, err) => {
    logger.warn(
      { jobId: job?.id, queue: worker.name, errorCode: err?.name },
      'queue job failed',
    );
  });
  worker.on('error', (err) => {
    logger.error({ err: { message: err.message }, queue: worker.name }, 'worker error');
  });
}

logger.info({ queues: [INGESTION_QUEUE, TELEGRAM_QUEUE] }, 'Waliin-Jobs worker started');

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'worker shutdown initiated');
  await Promise.allSettled(workers.map((worker) => worker.close()));
  await Promise.allSettled([closeQueues(), closePrisma()]);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
