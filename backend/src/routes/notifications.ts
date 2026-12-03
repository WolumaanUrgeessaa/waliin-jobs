import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';

export const notificationsRouter = Router();
const uuidSchema = z.uuid();
const preferenceSchema = z.object({ applicationUpdates: z.boolean(), interviews: z.boolean(), reminders: z.boolean() });

notificationsRouter.get('/preferences', async (req, res, next) => {
  try {
    const saved = await prisma.applicationNotificationPreference.findUnique({ where: { userId: req.user!.id } });
    res.json({ data: saved ?? { applicationUpdates: true, interviews: true, reminders: true } });
  } catch (error) { next(error); }
});

notificationsRouter.put('/preferences', async (req, res, next) => {
  try {
    const preferences = preferenceSchema.parse(req.body);
    const data = await prisma.applicationNotificationPreference.upsert({ where: { userId: req.user!.id }, create: { userId: req.user!.id, ...preferences }, update: preferences });
    res.json({ data });
  } catch (error) { next(error); }
});

notificationsRouter.get('/', async (req, res, next) => {
  try {
    const recipientUserId = req.user!.id;
    const [data, unreadCount] = await Promise.all([
      prisma.applicationNotification.findMany({
        where: { recipientUserId },
        select: { id: true, type: true, title: true, body: true, href: true, readAt: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: 50,
      }),
      prisma.applicationNotification.count({ where: { recipientUserId, readAt: null } }),
    ]);
    res.json({ data, meta: { unreadCount } });
  } catch (error) {
    next(error);
  }
});

notificationsRouter.patch('/:id/read', async (req, res, next) => {
  try {
    const id = uuidSchema.parse(req.params.id);
    const recipientUserId = req.user!.id;
    await prisma.applicationNotification.updateMany({
      where: { id, recipientUserId, readAt: null },
      data: { readAt: new Date() },
    });
    const notification = await prisma.applicationNotification.findFirst({
      where: { id, recipientUserId },
      select: { id: true, type: true, title: true, body: true, href: true, readAt: true, createdAt: true },
    });
    if (!notification) throw new ApiError(404, 'Notification not found', 'NOT_FOUND');
    res.json({ data: notification });
  } catch (error) {
    next(error);
  }
});

notificationsRouter.post('/read-all', async (req, res, next) => {
  try {
    const result = await prisma.applicationNotification.updateMany({
      where: { recipientUserId: req.user!.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.json({ data: { markedRead: result.count } });
  } catch (error) {
    next(error);
  }
});
