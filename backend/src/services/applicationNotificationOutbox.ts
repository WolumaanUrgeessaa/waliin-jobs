import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';

const MAX_ATTEMPTS = 8;
const DEFAULT_BATCH_SIZE = 25;
const UPCOMING_INTERVIEW_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Queue one reminder per scheduled interview time; the unique dedupe key makes polling idempotent. */
export async function enqueueUpcomingInterviewNotifications(now = new Date()): Promise<number> {
  const interviews = await prisma.interview.findMany({
    where: {
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
      startsAt: { gt: now, lte: new Date(now.getTime() + UPCOMING_INTERVIEW_WINDOW_MS) },
    },
    select: {
      id: true,
      startsAt: true,
      timezone: true,
      title: true,
      applicationId: true,
      application: { select: { profile: { select: { userId: true } }, job: { select: { title: true } } } },
    },
  });
  if (interviews.length === 0) return 0;
  const queuedAt = now;
  const result = await prisma.applicationNotificationOutbox.createMany({
    data: interviews.map((interview) => ({
      recipientUserId: interview.application.profile.userId,
      applicationId: interview.applicationId,
      type: 'UPCOMING_INTERVIEW' as const,
      title: 'Interview coming up',
      body: `${interview.application.job.title}: ${interview.title} is scheduled for ${interview.startsAt.toISOString()} (${interview.timezone}).`,
      href: `/career/applications/${interview.applicationId}`,
      availableAt: queuedAt,
      emailStatus: env.EMAIL_ENABLED ? 'PENDING' as const : 'SKIPPED' as const,
      emailAvailableAt: env.EMAIL_ENABLED ? queuedAt : null,
      dedupeKey: `interview:${interview.id}:upcoming:${interview.startsAt.toISOString()}`,
    })),
    skipDuplicates: true,
  });
  return result.count;
}

function retryDelayMs(attempt: number): number {
  return Math.min(60 * 60 * 1000, 15_000 * 2 ** Math.max(0, attempt - 1));
}

function safeErrorCode(error: unknown): string {
  const code = error instanceof Error ? error.name : 'DELIVERY_ERROR';
  return code.slice(0, 100);
}

async function deliverOne(id: string): Promise<'delivered' | 'cancelled' | 'skipped'> {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const claim = await tx.applicationNotificationOutbox.updateMany({
      where: {
        id,
        status: 'PENDING',
        availableAt: { lte: now },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { status: 'PROCESSING', attempts: { increment: 1 } },
    });
    if (claim.count !== 1) return 'skipped';

    const event = await tx.applicationNotificationOutbox.findUnique({ where: { id } });
    if (!event) return 'skipped';

    const preferences = await tx.applicationNotificationPreference.findUnique({ where: { userId: event.recipientUserId } });
    const enabled = event.type === 'REMINDER_DUE' ? preferences?.reminders !== false
      : ['INTERVIEW_SCHEDULED', 'INTERVIEW_UPDATED', 'UPCOMING_INTERVIEW'].includes(event.type) ? preferences?.interviews !== false
        : preferences?.applicationUpdates !== false;
    if (!enabled) {
      await tx.applicationNotificationOutbox.update({ where: { id }, data: { status: 'CANCELLED', processedAt: now, lastError: 'DISABLED_BY_RECIPIENT_PREFERENCE' } });
      return 'cancelled';
    }

    if (event.type === 'REMINDER_DUE') {
      const reminder = event.reminderId
        ? await tx.applicationReminder.findUnique({ where: { id: event.reminderId }, select: { status: true } })
        : null;
      if (!reminder || reminder.status !== 'PENDING') {
        await tx.applicationNotificationOutbox.update({
          where: { id },
          data: { status: 'CANCELLED', processedAt: now, lastError: 'Reminder is no longer pending.' },
        });
        return 'cancelled';
      }
    }

    await tx.applicationNotification.upsert({
      where: { outboxId: event.id },
      create: {
        recipientUserId: event.recipientUserId,
        outboxId: event.id,
        type: event.type,
        title: event.title,
        body: event.body,
        href: event.href,
        payload: event.payload == null ? undefined : (event.payload as never),
      },
      update: {},
    });
    await tx.applicationNotificationOutbox.update({
      where: { id },
      data: { status: 'DELIVERED', processedAt: now, lastError: null },
    });
    return 'delivered';
  });
}

async function recordFailure(id: string, error: unknown): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const event = await tx.applicationNotificationOutbox.findUnique({ where: { id }, select: { status: true, attempts: true } });
    if (!event || event.status !== 'PENDING') return;

    const attempts = event.attempts + 1;
    const terminal = attempts >= MAX_ATTEMPTS;
    await tx.applicationNotificationOutbox.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        attempts,
        status: terminal ? 'FAILED' : 'PENDING',
        availableAt: new Date(Date.now() + retryDelayMs(attempts)),
        processedAt: terminal ? new Date() : null,
        lastError: safeErrorCode(error),
      },
    });
  });
}

/**
 * Deliver a bounded batch of due outbox rows. Claiming, in-app delivery, and
 * marking DELIVERED happen in one transaction, so retries cannot create a
 * duplicate notification and a worker crash cannot strand a claimed row.
 */
export async function processApplicationNotificationOutboxBatch(
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<{ delivered: number; cancelled: number; failed: number }> {
  const now = new Date();
  const due = await prisma.applicationNotificationOutbox.findMany({
    where: { status: 'PENDING', availableAt: { lte: now }, attempts: { lt: MAX_ATTEMPTS } },
    select: { id: true },
    orderBy: [{ availableAt: 'asc' }, { createdAt: 'asc' }],
    take: Math.max(1, Math.min(batchSize, 100)),
  });

  let delivered = 0;
  let cancelled = 0;
  let failed = 0;
  for (const event of due) {
    try {
      const result = await deliverOne(event.id);
      if (result === 'delivered') delivered += 1;
      if (result === 'cancelled') cancelled += 1;
    } catch (error) {
      failed += 1;
      await recordFailure(event.id, error);
    }
  }
  return { delivered, cancelled, failed };
}
