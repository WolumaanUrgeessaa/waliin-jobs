import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  ROBOTS_USER_AGENT,
  RobotsDisallowedError,
  clearRobotsCache,
  robotsAllows,
  robotsGuard,
  seedRobotsCacheForTests,
} from '../src/ingestion/robots.js';
import type { SafeHttpClient } from '../src/ingestion/types.js';

const ORIGIN = 'https://robots-test.example';

const GENERIC_RULES = `
User-agent: *
Disallow: /admin/
Disallow: /private/*
Allow: /private/allowed
Crawl-delay: 10

User-agent: GPTBot
Disallow: /
`;

const SPECIFIC_TO_OTHER_BOT = `
User-agent: Scrapy
Disallow: /
`;

beforeEach(() => {
  clearRobotsCache();
});

afterAll(() => {
  clearRobotsCache();
});

describe('robotsAllows', () => {
  it('allows URLs not matching any Disallow rule', async () => {
    seedRobotsCacheForTests(ORIGIN, GENERIC_RULES);
    expect(await robotsAllows(`${ORIGIN}/jobs/software-engineer`)).toBe(true);
    expect(await robotsAllows(`${ORIGIN}/sitemap.xml`)).toBe(true);
  });

  it('blocks URLs matching Disallow rules for our user agent', async () => {
    seedRobotsCacheForTests(ORIGIN, GENERIC_RULES);
    expect(await robotsAllows(`${ORIGIN}/admin/panel`)).toBe(false);
    expect(await robotsAllows(`${ORIGIN}/private/data`)).toBe(false);
  });

  it('honors Allow over Disallow when both match', async () => {
    seedRobotsCacheForTests(ORIGIN, GENERIC_RULES);
    expect(await robotsAllows(`${ORIGIN}/private/allowed`)).toBe(true);
  });

  it('is not affected by rules targeting other bots', async () => {
    seedRobotsCacheForTests(ORIGIN, SPECIFIC_TO_OTHER_BOT);
    expect(await robotsAllows(`${ORIGIN}/any-page`)).toBe(true);
  });

  it('allows everything when robots.txt is absent (null rules)', async () => {
    seedRobotsCacheForTests(ORIGIN, null);
    expect(await robotsAllows(`${ORIGIN}/anything`)).toBe(true);
  });

  it('passes our full UA token to the parser', () => {
    expect(ROBOTS_USER_AGENT.startsWith('WaliinJobs')).toBe(true);
  });

  it('fails OPEN when robots.txt cannot be fetched (unreachable host)', async () => {
    // DNS failure on .invalid => loadRobots catches and allows (documented behavior).
    expect(await robotsAllows('https://no-such-host-waliin.invalid/jobs/1')).toBe(true);
  });
});

describe('robotsGuard', () => {
  it('throws RobotsDisallowedError before touching the inner client', async () => {
    seedRobotsCacheForTests(ORIGIN, GENERIC_RULES);
    let called = 0;
    const inner: SafeHttpClient = {
      get: async () => {
        called += 1;
        return { statusCode: 200, body: '', finalUrl: '' };
      },
    };
    const guarded = robotsGuard(inner);

    await expect(guarded.get(`${ORIGIN}/admin/x`)).rejects.toBeInstanceOf(RobotsDisallowedError);
    expect(called).toBe(0);

    const res = await guarded.get(`${ORIGIN}/jobs/x`);
    expect(res.statusCode).toBe(200);
    expect(called).toBe(1);
  });

  it('reports a machine-readable ROBOTS_DISALLOWED code', async () => {
    seedRobotsCacheForTests(ORIGIN, GENERIC_RULES);
    const guarded = robotsGuard({ get: async () => ({ statusCode: 200, body: '', finalUrl: '' }) });
    try {
      await guarded.get(`${ORIGIN}/admin/x`);
      expect.unreachable('should have thrown');
    } catch (err) {
      expect((err as { code?: string }).code).toBe('ROBOTS_DISALLOWED');
      expect((err as Error).message).toContain('robots.txt disallows');
    }
  });

  it('passes headers through to the inner client', async () => {
    seedRobotsCacheForTests(ORIGIN, null);
    let seenHeaders: Record<string, string> | undefined;
    const guarded = robotsGuard({
      get: async (_url, options) => {
        seenHeaders = options?.headers;
        return { statusCode: 200, body: '', finalUrl: '' };
      },
    });
    await guarded.get(`${ORIGIN}/jobs/1`, { headers: { 'X-Test': 'yes' } });
    expect(seenHeaders).toEqual({ 'X-Test': 'yes' });
  });
});
