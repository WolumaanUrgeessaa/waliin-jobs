import { randomBytes } from 'node:crypto';
import { ensureRedisConnected, getRedisClient } from './redis.js';

const OAUTH_STATE_TTL_SECONDS = 10 * 60; // 10 minutes
const KEY_PREFIX = 'wj:oauth-state:';

interface StoredState {
  provider: string;
  createdAt: number;
}

/**
 * Create a single-use OAuth state token and persist it to Redis so the
 * callback can verify the round-trip (CSRF protection for the OAuth flow).
 */
export async function createOAuthState(provider: string): Promise<string> {
  const state = randomBytes(32).toString('hex');
  await ensureRedisConnected();
  const data: StoredState = { provider, createdAt: Date.now() };
  await getRedisClient().set(`${KEY_PREFIX}${state}`, JSON.stringify(data), {
    EX: OAUTH_STATE_TTL_SECONDS,
  });
  return state;
}

/**
 * Validate and consume a state token. Returns the provider if valid, or null
 * if the state is missing, expired, or does not match the expected provider.
 * The token is always deleted (single-use).
 */
export async function consumeOAuthState(state: string, expectedProvider: string): Promise<boolean> {
  await ensureRedisConnected();
  const key = `${KEY_PREFIX}${state}`;
  const raw = await getRedisClient().get(key);
  // Always delete so the token cannot be replayed.
  await getRedisClient().del(key).catch(() => undefined);
  if (!raw) return false;
  try {
    const data = JSON.parse(raw) as StoredState;
    return data.provider === expectedProvider;
  } catch {
    return false;
  }
}
