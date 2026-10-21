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

// Phase 1 skeleton: processors are implemented in Phase 4 (ingestion) and 4B (Telegram).
const workers: Worker[] = [];

const ingestionWorker = new Worker(
  INGESTION_QUEUE,
  async (job: Job) => {
    logger.info({ jobId: job.id, jobName: job.name }, 'ingestion worker: processor not yet implemented');
    return { ok: true, skipped: true };
  },
  { connection: getQueueConnection(), concurrency: 1 },
);

const telegramWorker = new Worker(
  TELEGRAM_QUEUE,
  async (job: Job) => {
    logger.info({ jobId: job.id, jobName: job.name }, 'telegram worker: processor not yet implemented');
    return { ok: true, skipped: true };
  },
  { connection: getQueueConnection(), concurrency: 2 },
);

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
