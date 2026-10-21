import type { RedisClientType } from 'redis';
import { createClient } from 'redis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

let client: RedisClientType | null = null;

export function getRedisClient(): RedisClientType {
  if (!client) {
    client = createClient({ url: env.REDIS_URL });
    client.on('error', (err: Error) => {
      logger.warn({ err: { message: err.message } }, 'redis client error');
    });
  }
  return client;
}

export async function ensureRedisConnected(): Promise<void> {
  const c = getRedisClient();
  if (!c.isOpen) {
    await c.connect();
  }
}

export async function closeRedis(): Promise<void> {
  if (client?.isOpen) {
    await client.quit();
  }
}
