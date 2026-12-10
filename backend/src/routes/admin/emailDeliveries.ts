import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminEmailDeliveriesRouter = Router();
const uuidSchema = z.uuid();
const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const IDEMPOTENCY_WINDOW_MS = 23 * 60 * 60 * 1000;

function providerDefinitelyRejected(lastError: string | null): boolean {
  const match = /^RESEND_HTTP_(\d{3})$/.exec(lastError ?? '');
  if (!match) return false;
  const status = Number(match[1]);
  return status >= 400 && status < 500 && status !== 429;
}

function mayHaveBeenAccepted(firstAttemptAt: Date | null, lastError: string | null, now: Date): boolean {
  if (providerDefinitelyRejected(lastError)) return false;
  return !firstAttemptAt || now.getTime() - firstAttemptAt.getTime() >= IDEMPOTENCY_WINDOW_MS;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return 'Unavailable';
  const visible = local.length < 3 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

adminEmailDeliveriesRouter.get('/', async (req, res, next) => {
  try {
    const query = listSchema.parse(req.query);
    const where = { emailStatus: 'FAILED' as const };
    const [total, rows] = await Promise.all([
      prisma.applicationNotificationOutbox.count({ where }),
      prisma.applicationNotificationOutbox.findMany({
        where,
        select: {
          id: true,
          applicationId: true,
          type: true,
          title: true,
          emailAttempts: true,
          emailRetryGeneration: true,
          emailFirstAttemptAt: true,
          emailLastError: true,
          createdAt: true,
          recipient: { select: { name: true, email: true } },
          application: { select: { referenceNumber: true, job: { select: { title: true } } } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);

    const data = rows.map((row) => ({
      id: row.id,
      applicationId: row.applicationId,
      type: row.type,
      title: row.title,
      attempts: row.emailAttempts,
      retryGeneration: row.emailRetryGeneration,
      firstAttemptAt: row.emailFirstAttemptAt,
      lastError: row.emailLastError,
      createdAt: row.createdAt,
      recipientName: row.recipient.name,
      recipientEmailMasked: maskEmail(row.recipient.email),
      referenceNumber: row.application.referenceNumber,
      jobTitle: row.application.job.title,
      retryMayDuplicate: mayHaveBeenAccepted(row.emailFirstAttemptAt, row.emailLastError, new Date()),
    }));

    res.json({
      data,
      meta: {
        total,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        emailEnabled: env.EMAIL_ENABLED,
      },
    });
  } catch (error) {
    next(error);
  }
});

adminEmailDeliveriesRouter.post('/:id/retry', async (req, res, next) => {
  try {
    if (!env.EMAIL_ENABLED) throw new ApiError(409, 'Email delivery is disabled. Enable it before retrying failed messages.', 'EMAIL_DELIVERY_DISABLED');
    const id = uuidSchema.parse(req.params.id);
    const existing = await prisma.applicationNotificationOutbox.findFirst({
      where: { id, emailStatus: 'FAILED' },
      select: {
        emailAttempts: true,
        emailRetryGeneration: true,
        emailFirstAttemptAt: true,
        emailLastError: true,
        application: { select: { referenceNumber: true } },
      },
    });
    if (!existing) throw new ApiError(404, 'Terminal email failure not found', 'NOT_FOUND');

    const now = new Date();
    const duplicateRisk = mayHaveBeenAccepted(existing.emailFirstAttemptAt, existing.emailLastError, now);
    const rotateIdempotencyKey = duplicateRisk || providerDefinitelyRejected(existing.emailLastError);
    const updated = await prisma.applicationNotificationOutbox.updateMany({
      where: {
        id,
        emailStatus: 'FAILED',
        emailAttempts: existing.emailAttempts,
        emailRetryGeneration: existing.emailRetryGeneration,
      },
      data: {
        emailStatus: 'PENDING',
        emailAttempts: 0,
        emailAvailableAt: now,
        emailLockedAt: null,
        emailFirstAttemptAt: rotateIdempotencyKey ? null : existing.emailFirstAttemptAt,
        emailSentAt: null,
        emailLastError: null,
        ...(rotateIdempotencyKey ? { emailRetryGeneration: { increment: 1 } } : {}),
      },
    });
    if (updated.count !== 1) throw new ApiError(409, 'This email failure changed while you were retrying it. Refresh and try again.', 'EMAIL_RETRY_CONFLICT');

    await writeAuditLog({
      req,
      action: 'application.email_delivery_retried',
      entityType: 'application_notification_outbox',
      entityId: id,
      safeMetadata: {
        referenceNumber: existing.application.referenceNumber,
        previousAttempts: existing.emailAttempts,
        rotatedIdempotencyKey: rotateIdempotencyKey,
      },
    });
    res.json({ data: { id, status: 'PENDING', retryMayDuplicate: duplicateRisk } });
  } catch (error) {
    next(error);
  }
});
