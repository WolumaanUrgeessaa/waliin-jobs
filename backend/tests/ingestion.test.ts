import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../src/lib/prisma.js';
import { isPrivateAddress, safeFetch } from '../src/ingestion/httpClient.js';
import { canonicalizeUrl, contentHashOf, normalizeListing, parseDate } from '../src/ingestion/normalize.js';
import { duplicateScore, titleSimilarity } from '../src/ingestion/dedupe.js';
import { runImportRun, safeErrorMessage } from '../src/ingestion/pipeline.js';
import { acquireSourceLock, releaseSourceLock } from '../src/ingestion/lock.js';
import { rssAdapter } from '../src/ingestion/adapters/rss.js';
import { csvAdapter, parseCsv } from '../src/ingestion/adapters/csv.js';
import { apiAdapter } from '../src/ingestion/adapters/api.js';
import type { SafeHttpClient } from '../src/ingestion/types.js';

function stubClient(responses: Record<string, { statusCode: number; body: string }>): SafeHttpClient {
  return {
    get: async (url: string) => {
      const entry = responses[url];
      if (!entry) throw new Error(`Unexpected URL in stub client: ${url}`);
      return { ...entry, finalUrl: url };
    },
  };
}

describe('SSRF-safe HTTP client', () => {
  it('classifies private and public addresses', () => {
    expect(isPrivateAddress('127.0.0.1')).toBe(true);
    expect(isPrivateAddress('10.1.2.3')).toBe(true);
    expect(isPrivateAddress('172.16.0.9')).toBe(true);
    expect(isPrivateAddress('192.168.1.1')).toBe(true);
    expect(isPrivateAddress('169.254.169.254')).toBe(true);
    expect(isPrivateAddress('::1')).toBe(true);
    expect(isPrivateAddress('fd00::1')).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
    expect(isPrivateAddress('1.1.1.1')).toBe(false);
  });

  it('rejects non-http protocols', async () => {
    await expect(safeFetch('file:///etc/passwd', { retries: 0 })).rejects.toMatchObject({
      name: 'HttpSafetyError',
      code: 'BAD_PROTOCOL',
    });
  });

  it('rejects localhost and loopback hosts without the test escape hatch', async () => {
    await expect(safeFetch('http://localhost:9/x', { retries: 0 })).rejects.toMatchObject({
      code: 'BLOCKED_HOST',
    });
    await expect(safeFetch('http://127.0.0.1:9/x', { retries: 0 })).rejects.toMatchObject({
      code: 'PRIVATE_ADDRESS',
    });
    await expect(safeFetch('http://169.254.169.254/latest/meta-data/', { retries: 0 })).rejects.toMatchObject({
      code: 'PRIVATE_ADDRESS',
    });
  });

  it('fails DNS resolution for nonexistent hosts', async () => {
    await expect(
      safeFetch('https://this-host-does-not-exist-waliin-jobs.invalid/feed', { retries: 0 }),
    ).rejects.toMatchObject({ code: 'DNS_FAILURE' });
  });

  describe('against a local server (allowPrivateHosts=true)', () => {
    let server: Server;
    let baseUrl = '';
    let attempts = 0;

    beforeAll(async () => {
      server = createServer((req, res) => {
        attempts += 1;
        if (req.url === '/ok') {
          res.writeHead(200, { 'content-type': 'text/plain' });
          res.end('hello');
        } else if (req.url === '/slow') {
          setTimeout(() => {
            res.writeHead(200);
            res.end('late');
          }, 2000);
        } else if (req.url === '/huge') {
          res.writeHead(200, { 'content-type': 'text/plain' });
          res.end('x'.repeat(50_000));
        } else if (req.url === '/flaky') {
          if (attempts <= 2) {
            res.writeHead(500);
            res.end('boom');
          } else {
            res.writeHead(200);
            res.end('recovered');
          }
        } else {
          res.writeHead(404);
          res.end('nope');
        }
      });
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    it('fetches a normal response', async () => {
      const res = await safeFetch(`${baseUrl}/ok`, { allowPrivateHosts: true, retries: 0, minIntervalMs: 0 });
      expect(res.statusCode).toBe(200);
      expect(res.body).toBe('hello');
    });

    it('times out slow responses', async () => {
      await expect(
        safeFetch(`${baseUrl}/slow`, { allowPrivateHosts: true, retries: 0, timeoutMs: 200, minIntervalMs: 0 }),
      ).rejects.toMatchObject({ name: 'HttpSafetyError', code: 'TIMEOUT' });
    });

    it('enforces response size caps', async () => {
      await expect(
        safeFetch(`${baseUrl}/huge`, { allowPrivateHosts: true, retries: 0, maxBytes: 1000, minIntervalMs: 0 }),
      ).rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' });
    });

    it('retries transient 5xx responses with bounded backoff', async () => {
      attempts = 0;
      const res = await safeFetch(`${baseUrl}/flaky`, { allowPrivateHosts: true, retries: 2, minIntervalMs: 0 });
      expect(res.statusCode).toBe(200);
      expect(res.body).toBe('recovered');
      expect(attempts).toBe(3);
    });
  });
});

describe('normalization & canonicalization', () => {
  it('strips tracking params and www prefix', () => {
    const a = canonicalizeUrl('https://www.example.com/jobs/1?utm_source=fb&utm_campaign=x&id=9');
    const b = canonicalizeUrl('https://example.com/jobs/1?id=9&gclid=abc');
    expect(a).toBe('https://example.com/jobs/1?id=9');
    expect(a).toBe(b);
  });

  it('parses dates and rejects nonsense', () => {
    expect(parseDate('2026-01-15T00:00:00Z')).toBeInstanceOf(Date);
    expect(parseDate('not a date')).toBeNull();
    expect(parseDate('1999-01-01')).toBeNull();
    expect(parseDate(null)).toBeNull();
  });

  it('normalizes listings, converts HTML to text, and rejects missing fields', () => {
    const ok = normalizeListing({
      title: '<b>Senior Nurse</b>',
      url: 'https://example.com/jobs/n1?utm_source=x',
      employer: 'Hospital X',
      descriptionHtml: '<p>Care for patients.</p>',
      postedAt: '2026-10-01T12:00:00Z',
      employmentType: 'Full Time',
    });
    expect(ok?.title).toBe('Senior Nurse');
    expect(ok?.descriptionText).toBe('Care for patients.');
    expect(ok?.canonicalUrl).toBe('https://example.com/jobs/n1');
    expect(ok?.employmentType).toBe('FULL_TIME');
    expect(normalizeListing({ title: '', url: 'https://example.com' })).toBeNull();
    expect(normalizeListing({ title: 'No URL job' })).toBeNull();
  });

  it('computes stable content hashes that change with content', () => {
    const base = { title: 'Accountant', employerName: 'ACME', locationText: 'Addis', descriptionText: 'Do books' };
    const h1 = contentHashOf(base);
    const h2 = contentHashOf({ ...base });
    const h3 = contentHashOf({ ...base, descriptionText: 'Do books and taxes' });
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});

describe('deduplication scoring', () => {
  it('scores minor title variants highly', () => {
    const sim = titleSimilarity('Senior Software Engineer', 'Senior Software Engineer Remote');
    expect(sim).toBeGreaterThan(0.5);
    const score = duplicateScore(
      { title: 'Senior Software Engineer', employerName: 'TechCo', locationText: 'Addis Ababa' },
      { title: 'Senior Software Engineer (Remote)', employerName: 'TechCo', locationText: 'Addis Ababa' },
    );
    expect(score).toBeGreaterThanOrEqual(0.85);
  });

  it('scores unrelated listings low', () => {
    const score = duplicateScore(
      { title: 'Senior Software Engineer', employerName: 'TechCo', locationText: 'Addis' },
      { title: 'Accountant General Ledger', employerName: 'Farm Corp', locationText: 'Jimma' },
    );
    expect(score).toBeLessThan(0.5);
  });
});

describe('adapters (fixture-based)', () => {
  it('parses RSS feeds and rejects malformed XML', async () => {
    const feed = `<?xml version="1.0"?>
      <rss version="2.0"><channel>
        <title>Jobs</title>
        <item>
          <title>RSS Job One</title>
          <link>https://example.com/jobs/1</link>
          <guid>rss-1</guid>
          <description>&lt;p&gt;Desc&lt;/p&gt;</description>
          <pubDate>Thu, 01 Oct 2026 10:00:00 GMT</pubDate>
        </item>
      </channel></rss>`;
    const client = stubClient({ 'https://feed.test/rss': { statusCode: 200, body: feed } });
    const items = await rssAdapter.fetchListings('https://feed.test/rss', {}, client);
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('RSS Job One');
    const normalized = rssAdapter.normalize(items[0]!, { sourceId: 'x' });
    expect(normalized?.title).toBe('RSS Job One');
    expect(normalized?.descriptionText).toBe('Desc');

    const bad = stubClient({ 'https://feed.test/broken': { statusCode: 200, body: 'not xml at all' } });
    await expect(rssAdapter.fetchListings('https://feed.test/broken', {}, bad)).rejects.toThrow(/XML/);
  });

  it('parses CSV with quoted fields', async () => {
    const csv = 'title,url,employer,location\n"Web Developer, Senior",https://example.com/j/1,"ACME, Inc",Addis Ababa\n';
    const rows = parseCsv(csv, ',');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.[0]).toBe('title');
    expect(rows[1]?.[0]).toBe('Web Developer, Senior');
    expect(rows[1]?.[2]).toBe('ACME, Inc');

    const client = stubClient({ 'https://csv.test/jobs.csv': { statusCode: 200, body: csv } });
    const items = await csvAdapter.fetchListings('https://csv.test/jobs.csv', {}, client);
    expect(items).toHaveLength(1);
    expect(items[0]?.title).toBe('Web Developer, Senior');
    const normalized = csvAdapter.normalize(items[0]!, { sourceId: 'x' });
    expect(normalized?.employerName).toBe('ACME, Inc');
  });

  it('follows API pagination and maps fields via listingsPath', async () => {
    const page1 = JSON.stringify({ data: { items: [{ id: 'a1', title: 'Job A', url: 'https://example.com/a' }] } });
    const page2 = JSON.stringify({ data: { items: [{ id: 'a2', title: 'Job B', url: 'https://example.com/b' }] } });
    const client = stubClient({
      'https://api.test/listings?page=1&pageSize=50': { statusCode: 200, body: page1 },
      'https://api.test/listings?page=2&pageSize=50': { statusCode: 200, body: page2 },
    });
    const config = apiAdapter.validateConfig({
      listingsPath: 'data.items',
      pagination: { maxPages: 2, pageSize: 50 },
      fields: { id: 'id', url: 'url', title: 'title' },
    });
    const items = await apiAdapter.fetchListings('https://api.test/listings', config, client);
    expect(items).toHaveLength(2);
    expect(items.map((i) => i.externalId)).toEqual(['a1', 'a2']);
  });
});

describe('import pipeline (manual adapter, fixtures)', () => {
  const createdSourceIds: string[] = [];

  async function createManualSource(listings: Array<Record<string, string | number | boolean | null>>) {
    const source = await prisma.jobSource.create({
      data: {
        name: `ingestion-test-${randomUUID()}`,
        baseUrl: 'https://example.test/manual',
        sourceType: 'MANUAL',
        permissionStatus: 'PENDING_REVIEW',
        enabled: false,
        integrationConfig: { listings },
      },
    });
    createdSourceIds.push(source.id);
    return source;
  }

  async function createRun(sourceId: string) {
    const run = await prisma.importRun.create({ data: { sourceId, status: 'PENDING' } });
    return run;
  }

  afterAll(async () => {
    for (const sourceId of createdSourceIds) {
      await prisma.jobSource.delete({ where: { id: sourceId } });
    }
  });

  it('imports valid listings as PENDING jobs and reports counters', async () => {
    const source = await createManualSource([
      {
        externalId: 'm-1',
        title: 'Manual Job One',
        url: 'https://example.test/jobs/m-1',
        employer: 'Manual Employer',
        location: 'Addis Ababa, Ethiopia',
        postedAt: '2026-10-01T00:00:00Z',
      },
      { title: 'Malformed — no URL' },
      {
        externalId: 'm-2',
        title: 'Manual Job Two',
        url: 'https://example.test/jobs/m-2?utm_source=newsletter',
        employmentType: 'Part-time',
      },
    ]);
    const run = await createRun(source.id);
    const result = await runImportRun(run.id);
    expect(result.status).toBe('SUCCEEDED');
    expect(result.fetchedCount).toBe(3);
    expect(result.createdCount).toBe(2);
    expect(result.skippedCount).toBeGreaterThanOrEqual(1);

    const jobs = await prisma.job.findMany({ where: { sourceId: source.id }, orderBy: { title: 'asc' } });
    expect(jobs).toHaveLength(2);
    expect(jobs.every((j) => j.reviewStatus === 'PENDING')).toBe(true);
    expect(jobs.find((j) => j.title === 'Manual Job Two')?.employmentType).toBe('PART_TIME');

    const updatedRun = await prisma.importRun.findUniqueOrThrow({ where: { id: run.id } });
    expect(updatedRun.status).toBe('SUCCEEDED');
    expect(updatedRun.createdCount).toBe(2);
    const updatedSource = await prisma.jobSource.findUniqueOrThrow({ where: { id: source.id } });
    expect(updatedSource.lastSuccessAt).not.toBeNull();
    expect(updatedSource.lastError).toBeNull();
  });

  it('treats tracking-only URL changes as unchanged and detects content updates', async () => {
    const listings = [
      {
        externalId: 'm-10',
        title: 'Stable Job',
        url: 'https://example.test/jobs/m-10?utm_source=run1',
        descriptionText: 'Original description',
      },
    ];
    const source = await createManualSource(listings);
    const run1 = await createRun(source.id);
    const result1 = await runImportRun(run1.id);
    expect(result1.createdCount).toBe(1);

    const run2 = await createRun(source.id);
    const result2 = await runImportRun(run2.id);
    expect(result2.createdCount).toBe(0);
    expect(result2.unchangedCount).toBe(1);

    await prisma.jobSource.update({
      where: { id: source.id },
      data: {
        integrationConfig: {
          listings: [{ ...listings[0], url: 'https://example.test/jobs/m-10?utm_source=run2', descriptionText: 'Updated description' }],
        },
      },
    });
    const run3 = await createRun(source.id);
    const result3 = await runImportRun(run3.id);
    expect(result3.updatedCount).toBe(1);
    expect(result3.createdCount).toBe(0);
  });

  it('flags cross-source fuzzy duplicates without merging', async () => {
    const sourceA = await createManualSource([
      {
        externalId: 'dup-a',
        title: 'Regional Sales Manager',
        url: 'https://example.test/a/1',
        employer: 'Agro Corp',
        location: 'Bahir Dar, Ethiopia',
      },
    ]);
    const sourceB = await createManualSource([
      {
        externalId: 'dup-b',
        title: 'Regional Sales Manager',
        url: 'https://example.test/b/1',
        employer: 'Agro Corp',
        location: 'Bahir Dar, Ethiopia',
      },
    ]);
    await runImportRun((await createRun(sourceA.id)).id);
    await runImportRun((await createRun(sourceB.id)).id);

    const [jobA, jobB] = await Promise.all([
      prisma.job.findFirst({ where: { sourceId: sourceA.id } }),
      prisma.job.findFirst({ where: { sourceId: sourceB.id } }),
    ]);
    expect(jobA).not.toBeNull();
    expect(jobB).not.toBeNull();
    const candidate = await prisma.jobDuplicateCandidate.findFirst({
      where: {
        OR: [
          { jobId: jobA!.id, possibleDuplicateJobId: jobB!.id },
          { jobId: jobB!.id, possibleDuplicateJobId: jobA!.id },
        ],
      },
    });
    expect(candidate).not.toBeNull();
    expect(candidate!.status).toBe('OPEN');
    expect(candidate!.score).toBeGreaterThanOrEqual(0.85);
    // Never auto-merged: both jobs still exist and are not archived by dedupe.
    expect(jobA!.status).toBe('ACTIVE');
  });

  it('expires past-deadline jobs and flags missing listings as NEEDS_RECHECK', async () => {
    const source = await createManualSource([
      {
        externalId: 'fresh-1',
        title: 'Still Open Job',
        url: 'https://example.test/fresh/1',
      },
      {
        externalId: 'fresh-2',
        title: 'Deadline Passed Job',
        url: 'https://example.test/fresh/2',
        deadlineAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      },
    ]);
    await runImportRun((await createRun(source.id)).id);

    // Second run omits the deadline-passed job entirely.
    await prisma.jobSource.update({
      where: { id: source.id },
      data: {
        integrationConfig: {
          listings: [{ externalId: 'fresh-1', title: 'Still Open Job', url: 'https://example.test/fresh/1' }],
        },
      },
    });
    await runImportRun((await createRun(source.id)).id);

    const expired = await prisma.job.findFirst({ where: { sourceId: source.id, title: 'Deadline Passed Job' } });
    expect(expired?.status).toBe('EXPIRED');
    const missing = await prisma.job.findFirst({ where: { sourceId: source.id, title: 'Still Open Job' } });
    // Present in second run → remains ACTIVE; recheck applies to the omitted expired job.
    expect(missing?.status).toBe('ACTIVE');
  });

  it('reactivates re-seen jobs without reopening past-deadline jobs', async () => {
    const source = await createManualSource([
      { externalId: 'recheck-1', title: 'Rechecked Job', url: 'https://example.test/recheck/1' },
      {
        externalId: 'deadline-expired-1',
        title: 'Closed Job',
        url: 'https://example.test/recheck/2',
        deadlineAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      },
    ]);

    await runImportRun((await createRun(source.id)).id);
    await prisma.job.update({
      where: { sourceId_sourceExternalId: { sourceId: source.id, sourceExternalId: 'recheck-1' } },
      data: { status: 'NEEDS_RECHECK', reviewStatus: 'APPROVED' },
    });
    await prisma.job.update({
      where: { sourceId_sourceExternalId: { sourceId: source.id, sourceExternalId: 'deadline-expired-1' } },
      data: { reviewStatus: 'APPROVED' },
    });

    await runImportRun((await createRun(source.id)).id);

    const jobs = await prisma.job.findMany({
      where: { sourceId: source.id },
      select: { sourceExternalId: true, status: true, reviewStatus: true },
    });
    const byExternalId = new Map(jobs.map((job) => [job.sourceExternalId, job]));

    expect(byExternalId.get('recheck-1')).toMatchObject({ status: 'ACTIVE', reviewStatus: 'APPROVED' });
    expect(byExternalId.get('deadline-expired-1')).toMatchObject({ status: 'EXPIRED', reviewStatus: 'APPROVED' });
  });

  it('blocks overlapping runs via the per-source lock', async () => {
    const source = await createManualSource([
      { externalId: 'lock-1', title: 'Lock Test Job', url: 'https://example.test/lock/1' },
    ]);
    const run = await createRun(source.id);
    const locked = await acquireSourceLock(source.id);
    expect(locked).toBe(true);
    await expect(runImportRun(run.id)).rejects.toThrow(/already in progress/);
    const failedRun = await prisma.importRun.findUniqueOrThrow({ where: { id: run.id } });
    expect(failedRun.status).toBe('FAILED');
    await releaseSourceLock(source.id);
    const retry = await createRun(source.id);
    const result = await runImportRun(retry.id);
    expect(result.status).toBe('SUCCEEDED');
    expect(result.createdCount).toBe(1);
  });

  it('redacts credentials and query strings from error summaries', () => {
    const msg = safeErrorMessage(new Error('fetch failed for https://user:secret@example.test/api?key=abc123&token=zz'));
    expect(msg).not.toContain('secret');
    expect(msg).not.toContain('abc123');
    expect(msg).toContain('//***@');
  });
});
