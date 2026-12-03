import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import { TELEGRAM_QUEUE, getQueue } from '../lib/queues.js';
import { env } from '../config/env.js';
import { formatJobMessage } from './format.js';
import {
  TelegramApiError,
  isPublishingEnabledAtRuntime,
  redactTelegramText,
  telegramGetChat,
  telegramGetMe,
  telegramSendMessage,
} from './client.js';
import type { TelegramPublication } from '../generated/prisma/client.js';

const DUPLICATE_SKIP_SCORE = 0.85;

export interface EligibilityResult {
  eligible: boolean;
  reason?: string;
}

export async function checkJobEligibility(jobId: string): Promise<EligibilityResult> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { source: { select: { name: true } } },
  });
  if (!job) return { eligible: false, reason: 'JOB_NOT_FOUND' };
  if (job.reviewStatus !== 'APPROVED') return { eligible: false, reason: 'NOT_APPROVED' };
  if (job.status !== 'ACTIVE') return { eligible: false, reason: 'NOT_ACTIVE' };
  if (job.isDemo) return { eligible: false, reason: 'DEMO_JOB' };
  if (!job.applyUrl) return { eligible: false, reason: 'MISSING_APPLY_URL' };
  if (job.deadlineAt && job.deadlineAt.getTime() < Date.now()) {
    return { eligible: false, reason: 'DEADLINE_PASSED' };
  }
  const openDuplicate = await prisma.jobDuplicateCandidate.findFirst({
    where: {
      OR: [{ jobId: job.id, status: 'OPEN' }, { possibleDuplicateJobId: job.id, status: 'OPEN' }],
      score: { gte: DUPLICATE_SKIP_SCORE },
    },
    select: { id: true },
  });
  if (openDuplicate) return { eligible: false, reason: 'OPEN_DUPLICATE' };
  return { eligible: true };
}

function idempotencyKeyFor(channel: { channelKey: string }, jobId: string, contentHash: string): string {
  return `${channel.channelKey}:${jobId}:${contentHash.slice(0, 16)}`;
}

export interface CreatePublicationsResult {
  created: string[];
  queued: string[];
  skipped: Array<{ channelId: string; reason: string }>;
}

export async function createPublicationsForJob(jobId: string): Promise<CreatePublicationsResult> {
  const result: CreatePublicationsResult = { created: [], queued: [], skipped: [] };
  if (!isPublishingEnabledAtRuntime()) return result;

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { source: { select: { name: true } } },
  });
  if (!job) return result;

  const channels = await prisma.telegramChannel.findMany({ where: { enabled: true } });
  for (const channel of channels) {
    if (channel.publishMode === 'DISABLED') {
      result.skipped.push({ channelId: channel.id, reason: 'CHANNEL_DISABLED_MODE' });
      continue;
    }
    const eligibility = await checkJobEligibility(job.id);
    if (!eligibility.eligible) {
      result.skipped.push({ channelId: channel.id, reason: eligibility.reason ?? 'INELIGIBLE' });
      continue;
    }
    const idempotencyKey = idempotencyKeyFor(channel, job.id, job.contentHash);
    const existing = await prisma.telegramPublication.findUnique({ where: { idempotencyKey } });
    if (existing) {
      result.skipped.push({ channelId: channel.id, reason: 'ALREADY_PUBLISHED_VERSION' });
      continue;
    }
    const wantsQueue = channel.publishMode === 'AUTOMATIC';
    const publication = await prisma.telegramPublication.create({
      data: {
        id: randomUUID(),
        jobId: job.id,
        channelId: channel.id,
        idempotencyKey,
        status: wantsQueue ? 'QUEUED' : 'PENDING',
        queuedAt: wantsQueue ? new Date() : null,
      },
    });
    result.created.push(publication.id);
    if (wantsQueue) {
      await enqueuePublication(publication.id);
      result.queued.push(publication.id);
    }
  }
  return result;
}

export async function enqueuePublication(publicationId: string): Promise<void> {
  if (!isPublishingEnabledAtRuntime()) return;
  const queue = getQueue(TELEGRAM_QUEUE);
  await queue.add(
    'publish',
    { publicationId },
    {
      attempts: 4,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  );
}

export async function approvePublication(publicationId: string): Promise<TelegramPublication> {
  const publication = await prisma.telegramPublication.findUnique({ where: { id: publicationId } });
  if (!publication) throw new Error('Publication not found');
  if (publication.status !== 'PENDING') {
    throw new Error(`Cannot approve publication in status ${publication.status}`);
  }
  const updated = await prisma.telegramPublication.update({
    where: { id: publicationId },
    data: { status: 'QUEUED', queuedAt: new Date(), lastErrorCode: null, lastErrorMessage: null },
  });
  await enqueuePublication(publicationId);
  return updated;
}

export async function retryPublication(publicationId: string): Promise<TelegramPublication> {
  const publication = await prisma.telegramPublication.findUnique({ where: { id: publicationId } });
  if (!publication) throw new Error('Publication not found');
  if (publication.status !== 'FAILED' && publication.status !== 'CANCELLED') {
    throw new Error(`Cannot retry publication in status ${publication.status}`);
  }
  const updated = await prisma.telegramPublication.update({
    where: { id: publicationId },
    data: { status: 'QUEUED', queuedAt: new Date(), lastErrorCode: null, lastErrorMessage: null },
  });
  await enqueuePublication(publicationId);
  return updated;
}

export async function cancelPublication(publicationId: string): Promise<TelegramPublication> {
  const publication = await prisma.telegramPublication.findUnique({ where: { id: publicationId } });
  if (!publication) throw new Error('Publication not found');
  if (publication.status !== 'PENDING' && publication.status !== 'QUEUED') {
    throw new Error(`Cannot cancel publication in status ${publication.status}`);
  }
  return prisma.telegramPublication.update({
    where: { id: publicationId },
    data: { status: 'CANCELLED' },
  });
}

export async function testChannelConnection(channelIdOrKey: string): Promise<{ ok: boolean; botUsername?: string; chatTitle?: string }> {
  const me = await telegramGetMe();
  const chat = await telegramGetChat(channelIdOrKey);
  return { ok: true, botUsername: me.username, chatTitle: chat.title ?? chat.username };
}

export async function processPublication(publicationId: string): Promise<{ status: string }> {
  const publication = await prisma.telegramPublication.findUnique({
    where: { id: publicationId },
    include: {
      channel: true,
      job: { include: { source: { select: { name: true } } } },
    },
  });
  if (!publication) {
    return { status: 'NOT_FOUND' };
  }
  if (publication.status !== 'QUEUED') {
    logger.warn({ publicationId, status: publication.status }, 'telegram publication not QUEUED; skipping');
    return { status: publication.status };
  }

  const { job, channel } = publication;
  const message = formatJobMessage(
    {
      title: job.title,
      employerName: job.employerName,
      locationText: job.locationText,
      employmentType: job.employmentType,
      descriptionText: job.descriptionText,
      deadlineAt: job.deadlineAt,
      applyUrl: job.applyUrl,
      slug: job.slug,
      language: job.language,
      sourceName: job.source?.name,
    },
    env.WEB_BASE_URL,
  );

  await prisma.telegramPublication.update({
    where: { id: publicationId },
    data: { attempts: { increment: 1 } },
  });

  try {
    const sent = await telegramSendMessage(channel.channelId, message);
    const updated = await prisma.telegramPublication.update({
      where: { id: publicationId },
      data: {
        status: 'POSTED',
        telegramMessageId: String(sent.message_id),
        chatId: String(sent.chat.id),
        postedAt: new Date(),
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    });
    logger.info({ publicationId, chatId: updated.chatId }, 'telegram publication posted');
    return { status: 'POSTED' };
  } catch (err) {
    const apiErr = err instanceof TelegramApiError ? err : null;
    const transient = apiErr?.transient ?? false;
    const errorCode = apiErr?.errorCode ? String(apiErr.errorCode) : err instanceof Error ? err.name : 'UNKNOWN';
    const errorMessage = redactTelegramText(err instanceof Error ? err.message : String(err)).slice(0, 1000);

    await prisma.telegramPublication.update({
      where: { id: publicationId },
      data: {
        lastErrorCode: errorCode,
        lastErrorMessage: errorMessage,
        ...(transient ? {} : { status: 'FAILED' }),
      },
    });

    if (transient) {
      // In-process courtesy wait when Telegram supplies retry_after (rate limit).
      const retryAfterMs = apiErr?.retryAfterMs;
      if (retryAfterMs) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(retryAfterMs, 5_000)));
      }
      throw err instanceof Error ? err : new Error(errorMessage);
    }
    logger.warn({ publicationId, errorCode }, 'telegram publication failed permanently');
    return { status: 'FAILED' };
  }
}

export async function markPublicationFailedAfterRetries(publicationId: string): Promise<void> {
  await prisma.telegramPublication.updateMany({
    where: { id: publicationId, status: 'QUEUED' },
    data: { status: 'FAILED' },
  });
}
