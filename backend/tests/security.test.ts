import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { safeFetch, isPrivateAddress } from '../src/ingestion/httpClient.js';
import { normalizeListing } from '../src/ingestion/normalize.js';

const ADMIN_EMAIL = process.env.ADMIN_BOOTSTRAP_EMAIL ?? 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? 'replace_me_before_setup';

let agent: ReturnType<typeof request.agent>;
let csrf = '';
let sourceId = '';
let jobId = '';

function extractCsrf(res: request.Response): string {
  const setCookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  const value = setCookies
    ?.find((c) => c.startsWith('wj_csrf='))
    ?.split(';')[0]
    ?.split('=')[1];
  if (!value) throw new Error('wj_csrf cookie not set on login');
  return decodeURIComponent(value);
}

beforeAll(async () => {
  agent = request.agent(app);
  const login = await agent.post('/api/v1/admin/auth/login').send({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  expect(login.status).toBe(200);
  csrf = extractCsrf(login);

  const source = await prisma.jobSource.create({
    data: {
      name: `security-test-${randomUUID()}`,
      baseUrl: 'https://example.test/jobs',
      sourceType: 'MANUAL',
      permissionStatus: 'PENDING_REVIEW',
      enabled: false,
    },
  });
  sourceId = source.id;

  const job = await prisma.job.create({
    data: {
      sourceId,
      canonicalUrl: `https://example.test/jobs/${randomUUID()}`,
      slug: `security-test-${randomUUID()}`,
      title: 'Security Test Job',
      descriptionText: 'Baseline description',
      employmentType: 'FULL_TIME',
      reviewStatus: 'APPROVED',
      status: 'ACTIVE',
      contentHash: randomUUID(),
      isDemo: false,
    },
  });
  jobId = job.id;
});

afterAll(async () => {
  await prisma.job.deleteMany({ where: { sourceId } });
  await prisma.jobSource.deleteMany({ where: { id: sourceId } });
});

describe('SSRF restrictions (phase 6.1)', () => {
  it('classifies private, loopback, link-local and metadata addresses', async () => {
    expect(isPrivateAddress('127.0.0.1')).toBe(true);
    expect(isPrivateAddress('10.1.2.3')).toBe(true);
    expect(isPrivateAddress('172.16.0.1')).toBe(true);
    expect(isPrivateAddress('192.168.1.1')).toBe(true);
    expect(isPrivateAddress('169.254.169.254')).toBe(true);
    expect(isPrivateAddress('::1')).toBe(true);
    expect(isPrivateAddress('fe80::1')).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
  });

  it('blocks unsafe schemes and private targets at fetch time', async () => {
    await expect(safeFetch('file:///etc/passwd')).rejects.toThrow(/scheme|http/i);
    await expect(safeFetch('http://127.0.0.1:5433/')).rejects.toThrow(/private|blocked|loopback|address/i);
    await expect(safeFetch('http://169.254.169.254/latest/meta-data/')).rejects.toThrow(/private|blocked|address/i);
    await expect(safeFetch('http://[::1]/')).rejects.toThrow(/private|blocked|address/i);
  });
});

describe('unsafe URL rejection (javascript:/data: etc.)', () => {
  it('rejects javascript: and data: applyUrl on admin job update', async () => {
    const js = await agent
      .patch(`/api/v1/admin/jobs/${jobId}`)
      .set('x-csrf-token', csrf)
      .send({ applyUrl: 'javascript:alert(document.cookie)' });
    expect(js.status).toBe(400);

    const data = await agent
      .patch(`/api/v1/admin/jobs/${jobId}`)
      .set('x-csrf-token', csrf)
      .send({ applyUrl: 'data:text/html,<script>alert(1)</script>' });
    expect(data.status).toBe(400);

    const stored = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    expect(stored.applyUrl).toBeNull();
  });

  it('rejects javascript: canonicalUrl and non-http source base URLs', async () => {
    const job = await agent
      .patch(`/api/v1/admin/jobs/${jobId}`)
      .set('x-csrf-token', csrf)
      .send({ canonicalUrl: 'javascript:alert(1)' });
    expect(job.status).toBe(400);

    const source = await agent
      .post('/api/v1/admin/sources')
      .set('x-csrf-token', csrf)
      .send({
        name: `security-bad-url-${randomUUID()}`,
        baseUrl: 'javascript:alert(1)',
        sourceType: 'API',
      });
    expect(source.status).toBe(400);
  });

  it('drops non-http apply URLs during ingestion normalization', () => {
    const listing = normalizeListing({
      title: 'Normal Job',
      url: 'javascript:alert(1)',
    });
    expect(listing).toBeNull();

    const listing2 = normalizeListing({
      title: 'Normal Job',
      url: 'https://example.test/jobs/1',
      applyUrl: 'javascript:alert(1)',
    });
    expect(listing2).not.toBeNull();
    expect(listing2?.applyUrl).toBeNull();
  });
});

describe('XSS payloads in descriptions (phase 6.1)', () => {
  it('neutralizes script tags during ingestion normalization', () => {
    const listing = normalizeListing({
      title: '<script>alert("xss")</script>Software Engineer',
      url: 'https://example.test/jobs/xss-1',
      descriptionText: '<img src=x onerror=alert(1)> Build <style>body{display:none}</style> features.',
    });
    expect(listing).not.toBeNull();
    expect(listing?.title).not.toContain('<script');
    expect(listing?.descriptionText).not.toContain('<img');
    expect(listing?.descriptionText).not.toContain('<style');
    expect(listing?.descriptionText).toContain('Build');
  });

  it('stores description payloads as inert plain text served over JSON', async () => {
    const payload = '</script><script>alert(1)</script><img src=x onerror=alert(2)>';
    await agent
      .patch(`/api/v1/admin/jobs/${jobId}`)
      .set('x-csrf-token', csrf)
      .send({ descriptionText: payload });

    const res = await request(app).get(`/api/v1/jobs/${jobId}`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body.data.descriptionText).toBe(payload);

    const stored = await prisma.job.findUniqueOrThrow({ where: { id: jobId } });
    expect(stored.descriptionHtml).toBeNull();
    expect(stored.descriptionText).toBe(payload);
  });
});

describe('authorization and CSRF (phase 6.1)', () => {
  it('rejects unauthorized admin requests', async () => {
    expect((await request(app).get('/api/v1/admin/jobs')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/telegram')).status).toBe(401);
    expect(
      (await request(app).post('/api/v1/admin/jobs/00000000-0000-0000-0000-000000000000/approve')).status,
    ).toBe(401);
  });

  it('rejects state-changing admin requests without the CSRF header', async () => {
    const res = await agent
      .post(`/api/v1/admin/jobs/${jobId}/approve`)
      .send({});
    expect(res.status).toBe(403);
  });
});

describe('SQLi-style query params (phase 6.1)', () => {
  it('treats injection payloads as plain text and keeps data intact', async () => {
    const payload = `'; DROP TABLE "Job";--`;
    const before = await prisma.job.count();

    const publicRes = await request(app).get(`/api/v1/jobs?q=${encodeURIComponent(payload)}`);
    expect(publicRes.status).toBe(200);
    expect(Array.isArray(publicRes.body.data)).toBe(true);

    const adminRes = await agent.get(`/api/v1/admin/jobs?q=${encodeURIComponent(payload)}`);
    expect(adminRes.status).toBe(200);
    expect(Array.isArray(adminRes.body.data)).toBe(true);

    expect(await prisma.job.count()).toBeGreaterThanOrEqual(before);
  });
});

// MUST BE LAST: the login throttle consumes the per-IP budget for this process.
describe('login throttling (phase 6.1)', () => {
  it('rate-limits repeated failed logins', async () => {
    let throttled = false;
    for (let i = 0; i < 14; i += 1) {
      const res = await request(app)
        .post('/api/v1/admin/auth/login')
        .send({ email: `throttle-${i}@example.com`, password: 'definitely-wrong-password' });
      if (res.status === 429) {
        throttled = true;
        break;
      }
      expect([401, 400]).toContain(res.status);
    }
    expect(throttled).toBe(true);
  });
});
