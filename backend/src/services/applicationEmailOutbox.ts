import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { getSettings, type EmailSettings } from './settings.js';
import { formatEmailFrom, ResendEmailError, sendResendEmail } from './resendEmail.js';

const MAX_ATTEMPTS = 8;
const DEFAULT_BATCH_SIZE = 25;
const LOCK_TIMEOUT_MS = 5 * 60 * 1000;
const IDEMPOTENCY_WINDOW_GUARD_MS = 23 * 60 * 60 * 1000;

function retryDelayMs(attempt: number): number {
  return Math.min(60 * 60 * 1000, 15_000 * 2 ** Math.max(0, attempt - 1));
}

function safeEmailError(error: unknown): string {
  if (error instanceof ResendEmailError) return `RESEND_HTTP_${error.statusCode}`;
  return (error instanceof Error ? error.name : 'EMAIL_DELIVERY_ERROR').slice(0, 100);
}

function notificationLink(href: string | null): string {
  const base = new URL(env.WEB_BASE_URL);
  try {
    const candidate = new URL(href || '/career/notifications', base);
    return candidate.origin === base.origin ? candidate.toString() : new URL('/career/notifications', base).toString();
  } catch {
    return new URL('/career/notifications', base).toString();
  }
}

function emailAllowedForType(type: string, settings: EmailSettings): boolean {
  if (!settings.notificationsEnabled) return false;
  if (type === 'APPLICATION_STATUS_CHANGED' || type === 'APPLICATION_WITHDRAWN') return settings.applicationStatusNotifications;
  if (type === 'INTERVIEW_SCHEDULED' || type === 'INTERVIEW_UPDATED' || type === 'UPCOMING_INTERVIEW') return settings.interviewNotifications;
  if (type === 'REMINDER_DUE') return settings.reminderNotifications;
  return true;
}

async function claimEmail(id: string, now: Date, staleBefore: Date, safeCutoff: Date) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.applicationNotificationOutbox.findUnique({
      where: { id },
      select: {
        emailStatus: true,
        emailAvailableAt: true,
        emailLockedAt: true,
        emailFirstAttemptAt: true,
        emailAttempts: true,
        emailRetryGeneration: true,
      },
    });
    if (!row || row.emailAttempts >= MAX_ATTEMPTS) return null;

    const pendingAndDue = row.emailStatus === 'PENDING'
      && row.emailAvailableAt !== null
      && row.emailAvailableAt <= now;
    const abandonedAndSafeToRetry = row.emailStatus === 'PROCESSING'
      && row.emailLockedAt !== null
      && row.emailLockedAt < staleBefore
      && row.emailFirstAttemptAt !== null
      && row.emailFirstAttemptAt >= safeCutoff;
    if (!pendingAndDue && !abandonedAndSafeToRetry) return null;

    const claim = await tx.applicationNotificationOutbox.updateMany({
      where: {
        id,
        OR: [
          { emailStatus: 'PENDING', emailAvailableAt: { lte: now }, emailAttempts: { lt: MAX_ATTEMPTS } },
          {
            emailStatus: 'PROCESSING',
            emailLockedAt: { lt: staleBefore },
            emailFirstAttemptAt: { gte: safeCutoff },
            emailAttempts: { lt: MAX_ATTEMPTS },
          },
        ],
      },
      data: {
        emailStatus: 'PROCESSING',
        emailAttempts: { increment: 1 },
        emailLockedAt: now,
        emailFirstAttemptAt: row.emailFirstAttemptAt ?? now,
      },
    });
    if (claim.count !== 1) return null;

    return tx.applicationNotificationOutbox.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        reminderId: true,
        emailRetryGeneration: true,
        title: true,
        body: true,
        href: true,
        recipient: { select: { id: true, email: true } },
      },
    });
  });
}

async function recordEmailFailure(id: string, error: unknown): Promise<void> {
  const row = await prisma.applicationNotificationOutbox.findUnique({
    where: { id },
    select: { emailStatus: true, emailAttempts: true, emailLockedAt: true },
  });
  if (!row || row.emailStatus !== 'PROCESSING' || !row.emailLockedAt) return;

  const permanentProviderError = error instanceof ResendEmailError && !error.retryable;
  const terminal = permanentProviderError || row.emailAttempts >= MAX_ATTEMPTS;
  await prisma.applicationNotificationOutbox.updateMany({
    where: { id, emailStatus: 'PROCESSING', emailLockedAt: row.emailLockedAt },
    data: {
      emailStatus: terminal ? 'FAILED' : 'PENDING',
      emailAvailableAt: terminal ? null : new Date(Date.now() + retryDelayMs(row.emailAttempts)),
      emailLockedAt: null,
      emailLastError: safeEmailError(error),
    },
  });
}

/** Send due email deliveries without coupling their status to in-app delivery. */
export async function processApplicationEmailOutboxBatch(
  batchSize = DEFAULT_BATCH_SIZE,
): Promise<{ sent: number; failed: number; skipped: number }> {
  if (!env.EMAIL_ENABLED) return { sent: 0, failed: 0, skipped: 0 };

  const emailSettings = await getSettings('email') as EmailSettings;

  const now = new Date();
  const staleBefore = new Date(now.getTime() - LOCK_TIMEOUT_MS);
  const safeCutoff = new Date(now.getTime() - IDEMPOTENCY_WINDOW_GUARD_MS);

  // Do not retry an uncertain request after the provider's idempotency key may expire.
  const expired = await prisma.applicationNotificationOutbox.updateMany({
    where: {
      OR: [
        { emailStatus: 'PENDING', emailFirstAttemptAt: { lt: safeCutoff } },
        { emailStatus: 'PROCESSING', emailFirstAttemptAt: { lt: safeCutoff } },
        { emailStatus: 'PROCESSING', emailLockedAt: { lt: safeCutoff } },
      ],
    },
    data: { emailStatus: 'FAILED', emailLockedAt: null, emailAvailableAt: null, emailLastError: 'IDEMPOTENCY_WINDOW_EXPIRED' },
  });

  await prisma.applicationNotificationOutbox.updateMany({
    where: {
      emailStatus: 'PROCESSING',
      emailAttempts: { gte: MAX_ATTEMPTS },
      emailLockedAt: { lt: staleBefore },
    },
    data: { emailStatus: 'FAILED', emailLockedAt: null, emailAvailableAt: null, emailLastError: 'ATTEMPTS_EXHAUSTED' },
  });

  const due = await prisma.applicationNotificationOutbox.findMany({
    where: {
      OR: [
        { emailStatus: 'PENDING', emailAvailableAt: { lte: now }, emailAttempts: { lt: MAX_ATTEMPTS } },
        {
          emailStatus: 'PROCESSING',
          emailLockedAt: { lt: staleBefore },
          emailFirstAttemptAt: { gte: safeCutoff },
          emailAttempts: { lt: MAX_ATTEMPTS },
        },
      ],
    },
    select: { id: true },
    orderBy: [{ emailAvailableAt: 'asc' }, { createdAt: 'asc' }],
    take: Math.max(1, Math.min(batchSize, 100)),
  });

  let sent = 0;
  let failed = expired.count;
  let skipped = 0;
  for (const candidate of due) {
    const claimAt = new Date();
    try {
      const event = await claimEmail(candidate.id, claimAt, staleBefore, safeCutoff);
      if (!event) {
        skipped += 1;
        continue;
      }

      if (!emailAllowedForType(event.type, emailSettings)) {
        await prisma.applicationNotificationOutbox.updateMany({
          where: { id: event.id, emailStatus: 'PROCESSING', emailLockedAt: claimAt },
          data: { emailStatus: 'SKIPPED', emailAvailableAt: null, emailLockedAt: null, emailLastError: 'DISABLED_BY_SETTINGS' },
        });
        skipped += 1;
        continue;
      }

      const preferences = await prisma.applicationNotificationPreference.findUnique({ where: { userId: event.recipient.id } });
      const preferenceEnabled = event.type === 'REMINDER_DUE' ? preferences?.reminders !== false
        : ['INTERVIEW_SCHEDULED', 'INTERVIEW_UPDATED', 'UPCOMING_INTERVIEW'].includes(event.type) ? preferences?.interviews !== false
          : preferences?.applicationUpdates !== false;
      if (!preferenceEnabled) {
        await prisma.applicationNotificationOutbox.updateMany({
          where: { id: event.id, emailStatus: 'PROCESSING', emailLockedAt: claimAt },
          data: { emailStatus: 'SKIPPED', emailAvailableAt: null, emailLockedAt: null, emailLastError: 'DISABLED_BY_RECIPIENT_PREFERENCE' },
        });
        skipped += 1;
        continue;
      }

      if (event.reminderId) {
        const reminder = await prisma.applicationReminder.findUnique({
          where: { id: event.reminderId },
          select: { status: true },
        });
        if (!reminder || reminder.status !== 'PENDING') {
          await prisma.applicationNotificationOutbox.updateMany({
            where: { id: event.id, emailStatus: 'PROCESSING', emailLockedAt: claimAt },
            data: { emailStatus: 'CANCELLED', emailAvailableAt: null, emailLockedAt: null, emailLastError: 'REMINDER_NOT_PENDING' },
          });
          skipped += 1;
          continue;
        }
      }

      const target = notificationLink(event.href);
      await sendResendEmail({
        to: event.recipient.email,
        subject: event.title,
        text: `${event.body}\n\nView this update in your Waliin Jobs inbox:\n${target}`,
        idempotencyKey: `waliin-application-notification/${event.id}/${event.emailRetryGeneration}`,
        from: formatEmailFrom(emailSettings.senderName, emailSettings.senderEmail),
      });
      const result = await prisma.applicationNotificationOutbox.updateMany({
        where: { id: event.id, emailStatus: 'PROCESSING', emailLockedAt: claimAt },
        data: { emailStatus: 'SENT', emailSentAt: new Date(), emailLockedAt: null, emailAvailableAt: null, emailLastError: null },
      });
      if (result.count === 1) sent += 1;
      else skipped += 1;
    } catch (error) {
      failed += 1;
      await recordEmailFailure(candidate.id, error);
    }
  }

  return { sent, failed, skipped };
}
