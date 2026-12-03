import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getRedisClient } from '../lib/redis.js';

export const healthRouter = Router();

healthRouter.get('/live', (_req, res) => {
  res.json({ status: 'ok' });
});

healthRouter.get('/ready', async (_req, res) => {
  const checks: Record<string, 'ok' | 'error'> = { database: 'ok', redis: 'ok' };

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    checks.database = 'error';
  }

  try {
    const redis = getRedisClient();
    if (!redis.isOpen) {
      await redis.connect();
    }
    await redis.ping();
  } catch {
    checks.redis = 'error';
  }

  const ready = Object.values(checks).every((value) => value === 'ok');
  res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'unavailable', checks });
});
