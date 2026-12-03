import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

const sourceKey = `api-test-${randomUUID()}`;
let sourceId = '';
const jobIds: string[] = [];

async function createJob(overrides: {
  slug: string;
  title?: string;
  region?: string;
  city?: string;
  employmentType?: string;
  reviewStatus?: string;
  status?: string;
  postedAt?: Date;
  deadlineAt?: Date | null;
}): Promise<string> {
  const job = await prisma.job.create({
    data: {
      sourceId,
      sourceExternalId: overrides.slug,
      canonicalUrl: `https://example.test/${overrides.slug}`,
      applyUrl: `https://example.test/${overrides.slug}/apply`,
      slug: overrides.slug,
      title: overrides.title ?? 'API Test Job Title',
      employerName: 'API Test Employer',
      descriptionText: 'API test listing used by integration tests only.',
      locationText: 'Addis Ababa, Ethiopia',
      region: overrides.region ?? 'Addis Ababa',
      city: overrides.city ?? 'Addis Ababa',
      employmentType: (overrides.employmentType ?? 'UNKNOWN') as never,
      postedAt: overrides.postedAt ?? new Date(),
      deadlineAt: overrides.deadlineAt === undefined ? null : overrides.deadlineAt,
      status: (overrides.status ?? 'ACTIVE') as never,
      reviewStatus: (overrides.reviewStatus ?? 'APPROVED') as never,
      contentHash: `test-${overrides.slug}`,
      isDemo: false,
    },
  });
  jobIds.push(job.id);
  return job.id;
}

beforeAll(async () => {
  const source = await prisma.jobSource.create({
    data: {
      name: sourceKey,
      baseUrl: 'https://example.test',
      sourceType: 'MANUAL',
      permissionStatus: 'PENDING_REVIEW',
      enabled: false,
    },
  });
  sourceId = source.id;

  await createJob({
    slug: `${sourceKey}-software-engineer`,
    title: 'Software Engineer Extraordinary',
    employmentType: 'FULL_TIME',
    postedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    deadlineAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
  });
  await createJob({
    slug: `${sourceKey}-accountant`,
    title: 'Staff Accountant',
    region: 'Oromia',
    city: 'Adama',
    employmentType: 'PART_TIME',
    postedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    deadlineAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
  });
  await createJob({
    slug: `${sourceKey}-pending`,
    title: 'Pending Review Job',
    reviewStatus: 'PENDING',
  });
  await createJob({
    slug: `${sourceKey}-expired`,
    title: 'Expired Status Job',
    status: 'EXPIRED',
  });
});

afterAll(async () => {
  await prisma.job.deleteMany({ where: { sourceId } });
  await prisma.jobSource.delete({ where: { id: sourceId } });
});

describe('GET /api/v1/jobs', () => {
  it('returns only approved + active jobs with meta', async () => {
    // Scoped to the fixture source so real imported data cannot crowd the fixture out.
    const res = await request(app).get(`/api/v1/jobs?pageSize=50&sourceId=${sourceId}`);
    expect(res.status).toBe(200);
    expect(res.body.meta.pageSize).toBe(50);
    expect(Array.isArray(res.body.data)).toBe(true);
    const slugs = res.body.data.map((job: { slug: string }) => job.slug);
    expect(slugs).toContain(`${sourceKey}-software-engineer`);
    expect(slugs).not.toContain(`${sourceKey}-pending`);
    expect(slugs).not.toContain(`${sourceKey}-expired`);
    for (const job of res.body.data) {
      expect(job.sourceName).toBeTruthy();
    }
  });

  it('supports full-text search across title', async () => {
    const res = await request(app).get('/api/v1/jobs?q=Extraordinary&pageSize=50');
    expect(res.status).toBe(200);
    const slugs = res.body.data.map((job: { slug: string }) => job.slug);
    expect(slugs).toContain(`${sourceKey}-software-engineer`);
    expect(slugs).not.toContain(`${sourceKey}-accountant`);
  });

  it('filters by region, employment type and postedWithin', async () => {
    const regionRes = await request(app).get(
      `/api/v1/jobs?region=Oromia&pageSize=50&sourceId=${sourceId}`,
    );
    expect(regionRes.body.data.map((j: { slug: string }) => j.slug)).toEqual([
      `${sourceKey}-accountant`,
    ]);

    const typeRes = await request(app).get(
      `/api/v1/jobs?employmentType=PART_TIME&pageSize=50&sourceId=${sourceId}`,
    );
    expect(typeRes.body.data.map((j: { slug: string }) => j.slug)).toEqual([
      `${sourceKey}-accountant`,
    ]);

    const recentRes = await request(app).get(
      `/api/v1/jobs?postedWithin=3&pageSize=50&sourceId=${sourceId}`,
    );
    const recentSlugs = recentRes.body.data.map((j: { slug: string }) => j.slug);
    expect(recentSlugs).toContain(`${sourceKey}-software-engineer`);
    expect(recentSlugs).not.toContain(`${sourceKey}-accountant`);
  });

  it('sorts by deadline ascending when requested', async () => {
    const res = await request(app).get('/api/v1/jobs?sort=deadline&pageSize=50');
    const items = res.body.data.filter((j: { deadlineAt: string | null }) => j.deadlineAt);
    const deadlines = items.map((j: { deadlineAt: string }) => j.deadlineAt);
    const sorted = [...deadlines].sort();
    expect(deadlines).toEqual(sorted);
  });

  it('rejects oversized pageSize and invalid enums', async () => {
    const tooBig = await request(app).get('/api/v1/jobs?pageSize=500');
    expect(tooBig.status).toBe(400);
    expect(tooBig.body.error.code).toBe('VALIDATION_ERROR');

    const badEnum = await request(app).get('/api/v1/jobs?employmentType=NOPE');
    expect(badEnum.status).toBe(400);

    const sqlish = await request(app).get('/api/v1/jobs?region=%27%20OR%201%3D1--');
    expect(sqlish.status).toBe(200);
    expect(sqlish.body.data).toEqual([]);
  });

  it('paginates deterministically', async () => {
    const first = await request(app).get('/api/v1/jobs?page=1&pageSize=1&sort=newest');
    const second = await request(app).get('/api/v1/jobs?page=2&pageSize=1&sort=newest');
    expect(first.body.meta.page).toBe(1);
    expect(first.body.data).toHaveLength(1);
    if (first.body.data[0] && second.body.data[0]) {
      expect(first.body.data[0].id).not.toBe(second.body.data[0].id);
    }
  });
});

describe('GET /api/v1/jobs/:slugOrId', () => {
  it('returns full detail for an approved active job', async () => {
    const res = await request(app).get(`/api/v1/jobs/${sourceKey}-software-engineer`);
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Software Engineer Extraordinary');
    expect(res.body.data.applyUrl).toBe(`https://example.test/${sourceKey}-software-engineer/apply`);
    expect(res.body.data.descriptionText).toContain('API test listing');
    expect(res.body.data.sourceName).toBeTruthy();
  });

  it('returns 404 for unknown or non-public jobs', async () => {
    const unknown = await request(app).get('/api/v1/jobs/no-such-job-slug');
    expect(unknown.status).toBe(404);

    const pending = await request(app).get(`/api/v1/jobs/${sourceKey}-pending`);
    expect(pending.status).toBe(404);
  });
});

describe('taxonomy + sources endpoints', () => {
  it('lists active categories with counts', async () => {
    const res = await request(app).get('/api/v1/categories');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(12);
    expect(res.body.data[0]).toHaveProperty('slug');
    expect(res.body.data[0]).toHaveProperty('jobCount');
  });

  it('lists active locations and 404s unknown slugs', async () => {
    const res = await request(app).get('/api/v1/locations');
    expect(res.status).toBe(200);
    expect(res.body.data.some((l: { slug: string }) => l.slug === 'oromia')).toBe(true);

    const missing = await request(app).get('/api/v1/locations/not-a-location');
    expect(missing.status).toBe(404);
  });

  it('lists public sources that have approved active jobs', async () => {
    const res = await request(app).get('/api/v1/sources/public');
    expect(res.status).toBe(200);
    expect(res.body.data.some((s: { name: string }) => s.name === sourceKey)).toBe(true);
    for (const source of res.body.data) {
      expect(source).not.toHaveProperty('integrationConfig');
      expect(source).not.toHaveProperty('baseUrl');
    }
  });
});

describe('POST /api/v1/contact', () => {
  it('accepts a valid submission', async () => {
    const res = await request(app)
      .post('/api/v1/contact')
      .send({ name: 'Test Visitor', email: 'visitor@example.com', message: 'This is a test message body.' });
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ status: 'received' });
  });

  it('rejects invalid payloads', async () => {
    const res = await request(app)
      .post('/api/v1/contact')
      .send({ name: '', email: 'not-an-email', message: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
