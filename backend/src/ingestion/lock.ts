import { ensureRedisConnected, getRedisClient } from '../lib/redis.js';

const LOCK_TTL_SECONDS = 600;

function lockKey(sourceId: string): string {
  return `wj:ingest:lock:${sourceId}`;
}

export async function acquireSourceLock(sourceId: string): Promise<boolean> {
  await ensureRedisConnected();
  const result = await getRedisClient().set(lockKey(sourceId), '1', { NX: true, EX: LOCK_TTL_SECONDS });
  return result === 'OK';
}

export async function releaseSourceLock(sourceId: string): Promise<void> {
  await ensureRedisConnected();
  await getRedisClient().del(lockKey(sourceId));
}
