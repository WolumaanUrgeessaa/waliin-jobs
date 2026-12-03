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
import { runImportRun, runScheduledImport } from './ingestion/pipeline.js';
import { markPublicationFailedAfterRetries, processPublication } from './telegram/publish.js';
import { enqueueUpcomingInterviewNotifications, processApplicationNotificationOutboxBatch } from './services/applicationNotificationOutbox.js';
import { processApplicationEmailOutboxBatch } from './services/applicationEmailOutbox.js';
import { expirePremiumMemberships } from './services/premiumEntitlements.js';

const workers: Worker[] = [];

const ingestionWorker = new Worker(
  INGESTION_QUEUE,
  async (job: Job<{ sourceId?: string; runId?: string; scheduled?: boolean }>) => {
    if (job.data.runId) {
      const result = await runImportRun(job.data.runId);
      logger.info(
        { jobId: job.id, runId: job.data.runId, status: result.status, created: result.createdCount, updated: result.updatedCount },
        'ingestion run finished',
      );
      return result;
    }
    if (job.data.scheduled && job.data.sourceId) {
      const result = await runScheduledImport(job.data.sourceId);
      if (!result) {
        return { ok: false, skipped: true };
      }
      logger.info(
        { jobId: job.id, sourceId: job.data.sourceId, status: result.status, created: result.createdCount, updated: result.updatedCount },
        'scheduled ingestion run finished',
      );
      return result;
    }
    logger.warn({ jobId: job.id }, 'ingestion job missing runId/sourceId; skipping');
    return { ok: false, skipped: true };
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

let outboxPollInProgress = false;
async function pollApplicationNotificationOutbox(): Promise<void> {
  if (outboxPollInProgress) return;
  outboxPollInProgress = true;
  try {
    const upcomingQueued = await enqueueUpcomingInterviewNotifications();
    if (upcomingQueued > 0) logger.info({ count: upcomingQueued }, 'upcoming interview notifications queued');
    const [inAppResult, emailResult] = await Promise.allSettled([
      processApplicationNotificationOutboxBatch(),
      processApplicationEmailOutboxBatch(),
    ]);
    if (inAppResult.status === 'rejected') {
      logger.warn({ errorCode: inAppResult.reason instanceof Error ? inAppResult.reason.name : 'IN_APP_OUTBOX_ERROR' }, 'in-app notification outbox poll failed');
    }
    if (emailResult.status === 'rejected') {
      logger.warn({ errorCode: emailResult.reason instanceof Error ? emailResult.reason.name : 'EMAIL_OUTBOX_ERROR' }, 'email notification outbox poll failed');
    }
    if (inAppResult.status === 'fulfilled' && emailResult.status === 'fulfilled') {
      const inApp = inAppResult.value;
      const email = emailResult.value;
      if (inApp.delivered || inApp.cancelled || inApp.failed || email.sent || email.failed || email.skipped) {
        logger.info({ inApp, email }, 'application notification outbox batch processed');
      }
    }
  } catch (error) {
    logger.warn({ errorCode: error instanceof Error ? error.name : 'OUTBOX_POLL_ERROR' }, 'application notification outbox poll failed');
  } finally {
    outboxPollInProgress = false;
  }
}

const outboxPollTimer = setInterval(() => void pollApplicationNotificationOutbox(), 5_000);
outboxPollTimer.unref();
void pollApplicationNotificationOutbox();

const membershipExpiryTimer = setInterval(() => {
  void expirePremiumMemberships().then((count) => {
    if (count > 0) logger.info({ count }, 'premium memberships expired');
  }).catch((error: unknown) => {
    logger.warn({ errorCode: error instanceof Error ? error.name : 'PREMIUM_EXPIRY_ERROR' }, 'premium membership expiry pass failed');
  });
}, 60_000);
membershipExpiryTimer.unref();
void expirePremiumMemberships().then((count) => {
  if (count > 0) logger.info({ count }, 'premium memberships expired');
}).catch((error: unknown) => {
  logger.warn({ errorCode: error instanceof Error ? error.name : 'PREMIUM_EXPIRY_ERROR' }, 'premium membership expiry pass failed');
});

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
  clearInterval(outboxPollTimer);
  clearInterval(membershipExpiryTimer);
  await Promise.allSettled(workers.map((worker) => worker.close()));
  await Promise.allSettled([closeQueues(), closePrisma()]);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
