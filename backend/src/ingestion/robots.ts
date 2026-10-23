import RobotsParserImport from 'robots-parser';
import { logger } from '../lib/logger.js';
import { safeFetch } from './httpClient.js';
import type { SafeHttpClient } from './types.js';

// robots-parser ships a CJS build whose d.ts resolves oddly under NodeNext;
// the runtime default export is the parser factory function.
interface RobotsRules {
  isAllowed(url: string, ua?: string): boolean | undefined;
}
const RobotsParser = RobotsParserImport as unknown as (url: string, robotstxt: string) => RobotsRules;

export const ROBOTS_USER_AGENT = 'WaliinJobs/1.0 (+https://waliinjobs.example; job aggregator; contact ops@waliinjobs.example)';

const CACHE_TTL_MS = 24 * 60 * 60_000;

interface CacheEntry {
  parser: RobotsRules | null; // null = allow all (no robots.txt)
  fetchedAt: number;
}

const cache = new Map<string, CacheEntry>();

export class RobotsDisallowedError extends Error {
  readonly code = 'ROBOTS_DISALLOWED';

  constructor(url: string) {
    super(`robots.txt disallows fetching ${url} for ${ROBOTS_USER_AGENT.split(' ')[0]}`);
    this.name = 'RobotsDisallowedError';
  }
}

function cachedEntry(origin: string): CacheEntry | undefined {
  const entry = cache.get(origin);
  if (!entry) return undefined;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    cache.delete(origin);
    return undefined;
  }
  return entry;
}

async function loadRobots(origin: string): Promise<CacheEntry> {
  const existing = cachedEntry(origin);
  if (existing) return existing;

  const robotsUrl = `${origin}/robots.txt`;
  try {
    const res = await safeFetch(robotsUrl, { retries: 1 });
    let entry: CacheEntry;
    if (res.statusCode >= 200 && res.statusCode < 300) {
      entry = { parser: RobotsParser(robotsUrl, res.body), fetchedAt: Date.now() };
    } else if (res.statusCode >= 400 && res.statusCode < 500) {
      // No robots.txt (or client error) => nothing to enforce.
      entry = { parser: null, fetchedAt: Date.now() };
    } else {
      // 5xx: be permissive but remember only if we previously had a parse.
      logger.warn({ origin, statusCode: res.statusCode }, 'robots.txt fetch returned 5xx; allowing until next check');
      entry = { parser: null, fetchedAt: Date.now() };
    }
    cache.set(origin, entry);
    return entry;
  } catch (err) {
    // Network/SSRF failure fetching robots.txt: fail OPEN but log loudly.
    logger.warn(
      { origin, errorMessage: err instanceof Error ? err.message.slice(0, 200) : 'unknown' },
      'robots.txt fetch failed; allowing until next check',
    );
    const entry: CacheEntry = { parser: null, fetchedAt: Date.now() };
    cache.set(origin, entry);
    return entry;
  }
}

export async function robotsAllows(url: string): Promise<boolean> {
  const origin = new URL(url).origin;
  const entry = await loadRobots(origin);
  if (!entry.parser) return true;
  const allowed = entry.parser.isAllowed(url, ROBOTS_USER_AGENT);
  return allowed !== false;
}

export function clearRobotsCache(): void {
  cache.clear();
}

/** Test-only: seed parsed rules for an origin without network I/O. `null` = no robots.txt (allow all). */
export function seedRobotsCacheForTests(origin: string, robotsBody: string | null): void {
  cache.set(origin, {
    parser: robotsBody === null ? null : RobotsParser(`${origin}/robots.txt`, robotsBody),
    fetchedAt: Date.now(),
  });
}

export function robotsGuard(client: SafeHttpClient): SafeHttpClient {
  return {
    async get(url, options) {
      const allowed = await robotsAllows(url);
      if (!allowed) throw new RobotsDisallowedError(url);
      return client.get(url, options);
    },
  };
}
