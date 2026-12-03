import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { env, isPlaceholderValue } from '../../config/env.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';
import {
  approvePublication,
  cancelPublication,
  createPublicationsForJob,
  retryPublication,
  testChannelConnection,
} from '../../telegram/publish.js';
import { TelegramApiError, isPublishingEnabledAtRuntime } from '../../telegram/client.js';
import { formatJobMessage } from '../../telegram/format.js';

export const adminTelegramRouter = Router();

function uuidOr404(id: string): string {
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (!valid) {
    throw new ApiError(404, 'Not found', 'NOT_FOUND');
  }
  return id;
}

const publishModeValues = ['DISABLED', 'MANUAL_APPROVAL', 'AUTOMATIC'] as const;
const pubStatusValues = ['PENDING', 'QUEUED', 'POSTED', 'FAILED', 'SKIPPED', 'CANCELLED'] as const;

const channelCreateSchema = z.object({
  channelKey: z.string().min(1).max(100),
  channelId: z.string().min(1).max(200),
  name: z.string().max(200).nullish(),
  enabled: z.boolean().default(true),
  publishMode: z.enum(publishModeValues).default('MANUAL_APPROVAL'),
});

const channelPatchSchema = z.object({
  channelId: z.string().min(1).max(200).optional(),
  name: z.string().max(200).nullish(),
  enabled: z.boolean().optional(),
  publishMode: z.enum(publishModeValues).optional(),
});

const listQuerySchema = z.object({
  status: z.enum(pubStatusValues).optional(),
  channelId: z.uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const channelSelect = {
  id: true,
  channelKey: true,
  channelId: true,
  name: true,
  enabled: true,
  publishMode: true,
  createdAt: true,
  updatedAt: true,
} as const;

const publicationSelect = {
  id: true,
  status: true,
  attempts: true,
  lastErrorCode: true,
  lastErrorMessage: true,
  queuedAt: true,
  postedAt: true,
  createdAt: true,
  updatedAt: true,
  telegramMessageId: true,
  chatId: true,
  job: { select: { id: true, slug: true, title: true, employerName: true } },
  channel: { select: { id: true, channelKey: true, channelId: true } },
} as const;

function tokenConfigured(): boolean {
  const token = process.env.TELEGRAM_BOT_TOKEN || env.TELEGRAM_BOT_TOKEN;
  // A .env.example placeholder is NOT a configured token — report honestly so
  // the panel doesn't show "Bot token configured: yes" while getMe 404s.
  return Boolean(token) && !isPlaceholderValue(token);
}

adminTelegramRouter.get('/', async (_req, res, next) => {
  try {
    const [channels, counts] = await Promise.all([
      prisma.telegramChannel.findMany({ select: channelSelect, orderBy: { createdAt: 'asc' } }),
      prisma.telegramPublication.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    res.json({
      data: {
        publishingEnabled: isPublishingEnabledAtRuntime(),
        defaultMode: env.TELEGRAM_PUBLISHING_MODE,
        tokenConfigured: tokenConfigured(),
        channels,
        publicationCounts: counts.map((c) => ({ status: c.status, count: c._count._all })),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.post('/channels', async (req, res, next) => {
  try {
    const body = channelCreateSchema.parse(req.body);
    const channel = await prisma.telegramChannel.create({
      data: { id: randomUUID(), ...body },
      select: channelSelect,
    });
    await writeAuditLog({
      req,
      action: 'telegram.channel.created',
      entityType: 'telegram_channel',
      entityId: channel.id,
      safeMetadata: { channelKey: channel.channelKey, publishMode: channel.publishMode },
    });
    res.status(201).json({ data: channel });
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.patch('/channels/:id', async (req, res, next) => {
  try {
    const body = channelPatchSchema.parse(req.body);
    if (Object.keys(body).length === 0) {
      throw new ApiError(400, 'No fields to update', 'BAD_REQUEST');
    }
    const id = uuidOr404(req.params.id);
    const channel = await prisma.telegramChannel.update({
      where: { id },
      data: {
        ...body,
        name: body.name === undefined ? undefined : body.name,
      },
      select: channelSelect,
    });
    await writeAuditLog({
      req,
      action: 'telegram.channel.updated',
      entityType: 'telegram_channel',
      entityId: channel.id,
      safeMetadata: { fields: Object.keys(body) },
    });
    res.json({ data: channel });
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.post('/channels/:id/test', async (req, res, next) => {
  try {
    const id = uuidOr404(req.params.id);
    const channel = await prisma.telegramChannel.findUnique({ where: { id } });
    if (!channel) {
      throw new ApiError(404, 'Channel not found', 'NOT_FOUND');
    }
    try {
      const result = await testChannelConnection(channel.channelId);
      await writeAuditLog({
        req,
        action: 'telegram.channel.tested',
        entityType: 'telegram_channel',
        entityId: channel.id,
        safeMetadata: { ok: true },
      });
      res.json({ data: result });
    } catch (err) {
      if (err instanceof TelegramApiError) {
        throw new ApiError(502, err.message, 'TELEGRAM_API_ERROR');
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.get('/publications', async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.channelId ? { channelId: query.channelId } : {}),
    };
    const [total, data] = await Promise.all([
      prisma.telegramPublication.count({ where }),
      prisma.telegramPublication.findMany({
        where,
        select: publicationSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    res.json({ data, meta: { total, page: query.page, pageSize: query.pageSize } });
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.post('/publications/:id/approve', async (req, res, next) => {
  try {
    const id = uuidOr404(req.params.id);
    try {
      const publication = await approvePublication(id);
      await writeAuditLog({
        req,
        action: 'telegram.publication.approved',
        entityType: 'telegram_publication',
        entityId: publication.id,
      });
      res.json({ data: publication });
    } catch (err) {
      if (err instanceof Error && err.message === 'Publication not found') {
        throw new ApiError(404, 'Publication not found', 'NOT_FOUND');
      }
      throw new ApiError(409, err instanceof Error ? err.message : 'Cannot approve', 'INVALID_TRANSITION');
    }
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.post('/publications/:id/retry', async (req, res, next) => {
  try {
    const id = uuidOr404(req.params.id);
    try {
      const publication = await retryPublication(id);
      await writeAuditLog({
        req,
        action: 'telegram.publication.retried',
        entityType: 'telegram_publication',
        entityId: publication.id,
      });
      res.json({ data: publication });
    } catch (err) {
      if (err instanceof Error && err.message === 'Publication not found') {
        throw new ApiError(404, 'Publication not found', 'NOT_FOUND');
      }
      throw new ApiError(409, err instanceof Error ? err.message : 'Cannot retry', 'INVALID_TRANSITION');
    }
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.post('/publications/:id/cancel', async (req, res, next) => {
  try {
    const id = uuidOr404(req.params.id);
    try {
      const publication = await cancelPublication(id);
      await writeAuditLog({
        req,
        action: 'telegram.publication.cancelled',
        entityType: 'telegram_publication',
        entityId: publication.id,
      });
      res.json({ data: publication });
    } catch (err) {
      if (err instanceof Error && err.message === 'Publication not found') {
        throw new ApiError(404, 'Publication not found', 'NOT_FOUND');
      }
      throw new ApiError(409, err instanceof Error ? err.message : 'Cannot cancel', 'INVALID_TRANSITION');
    }
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.post('/jobs/:jobId/publish', async (req, res, next) => {
  try {
    const job = await prisma.job.findUnique({ where: { id: req.params.jobId }, select: { id: true } });
    if (!job) {
      throw new ApiError(404, 'Job not found', 'NOT_FOUND');
    }
    const result = await createPublicationsForJob(job.id);
    await writeAuditLog({
      req,
      action: 'telegram.publications.requested',
      entityType: 'job',
      entityId: job.id,
      safeMetadata: { created: result.created.length, queued: result.queued.length },
    });
    res.status(201).json({ data: result });
  } catch (err) {
    next(err);
  }
});

adminTelegramRouter.get('/preview/:jobId', async (req, res, next) => {
  try {
    const job = await prisma.job.findUnique({
      where: { id: req.params.jobId },
      include: { source: { select: { name: true } } },
    });
    if (!job) {
      throw new ApiError(404, 'Job not found', 'NOT_FOUND');
    }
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
    res.json({ data: { message, length: message.length } });
  } catch (err) {
    next(err);
  }
});
