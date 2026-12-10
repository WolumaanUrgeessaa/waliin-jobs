import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

const ADMIN_EMAIL = process.env.ADMIN_BOOTSTRAP_EMAIL ?? 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? 'replace_me_before_setup';

let adminAgent: ReturnType<typeof request.agent>;
let editorAgent: ReturnType<typeof request.agent>;
let editorUserId = '';
let premiumCandidateId = '';
let sourceId = '';
let pendingJobId = '';
let adminCsrf = '';
let editorCsrf = '';

function extractCsrf(res: request.Response): string {
  const setCookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  const csrfCookie = setCookies?.find((c) => c.startsWith('wj_csrf='));
  const value = csrfCookie?.split(';')[0]?.split('=')[1];
  if (!value) {
    throw new Error('wj_csrf cookie not set on login');
  }
  return decodeURIComponent(value);
}

beforeAll(async () => {
  adminAgent = request.agent(app);
  const login = await adminAgent.post('/api/v1/admin/auth/login').send({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  expect(login.status).toBe(200);
  adminCsrf = extractCsrf(login);

  const source = await prisma.jobSource.create({
    data: {
      name: `admin-test-${randomUUID()}`,
      baseUrl: 'https://example.test',
      sourceType: 'MANUAL',
      permissionStatus: 'PENDING_REVIEW',
      enabled: true,
    },
  });
  sourceId = source.id;

  const job = await prisma.job.create({
    data: {
      sourceId,
      sourceExternalId: 'admin-pending-1',
      canonicalUrl: 'https://example.test/admin-pending-1',
      slug: `admin-test-pending-${randomUUID()}`,
      title: 'Pending Moderation Job',
      employerName: 'Moderation Test Employer',
      descriptionText: 'Pending job created for admin moderation tests.',
      employmentType: 'FULL_TIME',
      reviewStatus: 'PENDING',
      contentHash: 'admin-pending-1',
      isDemo: false,
    },
  });
  pendingJobId = job.id;

  const editor = await prisma.user.create({
    data: {
      email: `editor-${randomUUID()}@test.local`,
      name: 'Test Editor',
      role: 'EDITOR',
      passwordHash: await import('../src/lib/password.js').then((m) => m.hashPassword('editor-test-password-1')),
      isActive: true,
    },
  });
  editorUserId = editor.id;

  const premiumCandidate = await prisma.user.create({
    data: { email: `premium-candidate-${randomUUID()}@test.local`, name: 'Premium Test Candidate', role: 'CANDIDATE', isActive: true },
  });
  premiumCandidateId = premiumCandidate.id;
  await prisma.membership.create({
    data: { userId: premiumCandidate.id, source: 'ADMIN_WHITELIST', status: 'ACTIVE', reason: 'Authorization regression test' },
  });
  await prisma.premiumWhitelist.create({
    data: { userId: premiumCandidate.id, source: 'ADMIN_WHITELIST', reason: 'Authorization regression test', grantedByUserId: (await prisma.user.findUniqueOrThrow({ where: { email: ADMIN_EMAIL }, select: { id: true } })).id },
  });

  editorAgent = request.agent(app);
  const editorLogin = await editorAgent.post('/api/v1/admin/auth/login').send({
    email: editor.email,
    password: 'editor-test-password-1',
  });
  expect(editorLogin.status).toBe(200);
  editorCsrf = extractCsrf(editorLogin);
}, 60_000);

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: { entityId: { in: [editorUserId, sourceId, pendingJobId].filter(Boolean) } },
  });
  await prisma.job.deleteMany({ where: { sourceId } });
  await prisma.jobSource.deleteMany({ where: { id: sourceId } });
  await prisma.user.deleteMany({ where: { id: editorUserId } });
  await prisma.user.deleteMany({ where: { id: premiumCandidateId } });
});

describe('admin auth & authorization', () => {
  it('blocks unauthenticated admin requests with 401', async () => {
    const res = await request(app).get('/api/v1/admin/dashboard');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects invalid credentials with 401', async () => {
    const res = await request(app).post('/api/v1/admin/auth/login').send({
      email: ADMIN_EMAIL,
      password: 'definitely-wrong-password',
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns current user on /me with a valid session', async () => {
    const res = await adminAgent.get('/api/v1/admin/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(ADMIN_EMAIL);
    expect(res.body.user.role).toBe('ADMIN');
  });

  it('rejects state-changing admin requests without CSRF token with 403', async () => {
    const res = await adminAgent.post('/api/v1/admin/sources').send({
      name: 'no-csrf-source',
      baseUrl: 'https://example.test/x',
      sourceType: 'MANUAL',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('forbids EDITOR from accessing user management with 403', async () => {
    const res = await editorAgent.get('/api/v1/admin/users').set('x-csrf-token', editorCsrf);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('forbids EDITOR from reading audit logs with 403', async () => {
    const res = await editorAgent.get('/api/v1/admin/audit-logs').set('x-csrf-token', editorCsrf);
    expect(res.status).toBe(403);
  });

  it('forbids EDITOR from managing premium memberships', async () => {
    const res = await editorAgent.get('/api/v1/admin/premium/candidates').set('x-csrf-token', editorCsrf);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('does not allow manually activated paid premium access', async () => {
    const res = await adminAgent
      .post('/api/v1/admin/premium/grants')
      .set('x-csrf-token', adminCsrf)
      .send({ userId: premiumCandidateId, source: 'PAID', reason: 'Payment gate regression test' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PAYMENT_INTEGRATION_REQUIRED');
  });

  it('revokes a parallel whitelist when membership access is suspended', async () => {
    const res = await adminAgent
      .post(`/api/v1/admin/premium/${premiumCandidateId}/suspend`)
      .set('x-csrf-token', adminCsrf)
      .send({ reason: 'Suspension regression test' });
    expect(res.status).toBe(200);
    const whitelist = await prisma.premiumWhitelist.findUnique({ where: { userId: premiumCandidateId } });
    expect(whitelist?.revokedAt).toBeInstanceOf(Date);
  });

  it('blocks self-deactivation of the current admin account', async () => {
    const me = await adminAgent.get('/api/v1/admin/auth/me');
    const res = await adminAgent
      .patch(`/api/v1/admin/users/${me.body.user.id}`)
      .set('x-csrf-token', adminCsrf)
      .send({ isActive: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SELF_LOCKOUT');
  });
});

describe('admin workflow', () => {
  it('serves dashboard counts to authenticated users', async () => {
    const res = await adminAgent.get('/api/v1/admin/dashboard');
    expect(res.status).toBe(200);
    expect(res.body.jobs).toHaveProperty('pending');
    expect(res.body.sources).toHaveProperty('total');
    expect(res.body.freshness).toHaveProperty('lastImportAt');
  });

  it('creates, updates, and lists sources (EDITOR)', async () => {
    const created = await editorAgent
      .post('/api/v1/admin/sources')
      .set('x-csrf-token', editorCsrf)
      .send({
        name: `editor-source-${randomUUID()}`,
        baseUrl: 'https://example.test/feed',
        sourceType: 'RSS',
        attributionText: 'Imported from example.test',
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const patched = await editorAgent
      .patch(`/api/v1/admin/sources/${id}`)
      .set('x-csrf-token', editorCsrf)
      .send({ notes: 'Reviewed by editor test', permissionStatus: 'PERMITTED' });
    expect(patched.status).toBe(200);
    expect(patched.body.data.permissionStatus).toBe('PERMITTED');

    const list = await editorAgent.get('/api/v1/admin/sources').set('x-csrf-token', editorCsrf);
    expect(list.status).toBe(200);
    expect(list.body.data.some((s: { id: string }) => s.id === id)).toBe(true);
    expect(list.body.data[0]).not.toHaveProperty('integrationConfig');

    const detail = await editorAgent.get(`/api/v1/admin/sources/${id}`).set('x-csrf-token', editorCsrf);
    expect(detail.status).toBe(200);
    expect(detail.body.data).toHaveProperty('integrationConfig');
    expect(detail.body.data.baseUrl).toBe('https://example.test/feed');

    const missing = await editorAgent
      .get('/api/v1/admin/sources/does-not-exist')
      .set('x-csrf-token', editorCsrf);
    expect(missing.status).toBe(404);

    await prisma.jobSource.delete({ where: { id } });
  });

  it('partial source PATCH never resets unspecified fields (no create-default leak)', async () => {
    const created = await editorAgent
      .post('/api/v1/admin/sources')
      .set('x-csrf-token', editorCsrf)
      .send({
        name: `patch-guard-${randomUUID()}`,
        baseUrl: 'https://example.test/patch-guard',
        sourceType: 'HTML',
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    // Establish a reviewed, enabled state first.
    await editorAgent
      .patch(`/api/v1/admin/sources/${id}`)
      .set('x-csrf-token', editorCsrf)
      .send({ permissionStatus: 'PERMITTED', enabled: true, scheduleMinutes: 60 });

    // Enabling alone must not revert permissionStatus (regression: Zod 4
    // .partial() kept create-schema defaults, resetting it to PENDING_REVIEW).
    const enableOnly = await editorAgent
      .patch(`/api/v1/admin/sources/${id}`)
      .set('x-csrf-token', editorCsrf)
      .send({ enabled: true });
    expect(enableOnly.status).toBe(200);
    expect(enableOnly.body.data.permissionStatus).toBe('PERMITTED');
    expect(enableOnly.body.data.enabled).toBe(true);
    expect(enableOnly.body.data.scheduleMinutes).toBe(60);

    // A notes-only PATCH must not disable the source or reset its schedule.
    const notesOnly = await editorAgent
      .patch(`/api/v1/admin/sources/${id}`)
      .set('x-csrf-token', editorCsrf)
      .send({ notes: 'note-only patch' });
    expect(notesOnly.status).toBe(200);
    expect(notesOnly.body.data.enabled).toBe(true);
    expect(notesOnly.body.data.permissionStatus).toBe('PERMITTED');
    expect(notesOnly.body.data.scheduleMinutes).toBe(60);

    // An empty PATCH is still rejected.
    const empty = await editorAgent
      .patch(`/api/v1/admin/sources/${id}`)
      .set('x-csrf-token', editorCsrf)
      .send({});
    expect(empty.status).toBe(400);

    await prisma.jobSource.delete({ where: { id } });
  });

  it('rejects running a non-permitted source', async () => {
    const res = await editorAgent
      .post(`/api/v1/admin/sources/${sourceId}/run`)
      .set('x-csrf-token', editorCsrf)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SOURCE_NOT_PERMITTED');
  });

  it('lists jobs and approves a pending job (EDITOR)', async () => {
    const list = await editorAgent
      .get('/api/v1/admin/jobs?reviewStatus=PENDING')
      .set('x-csrf-token', editorCsrf);
    expect(list.status).toBe(200);
    expect(list.body.data.some((j: { id: string }) => j.id === pendingJobId)).toBe(true);

    const approved = await editorAgent
      .post(`/api/v1/admin/jobs/${pendingJobId}/approve`)
      .set('x-csrf-token', editorCsrf);
    expect(approved.status).toBe(200);
    expect(approved.body.data.reviewStatus).toBe('APPROVED');

    const again = await editorAgent
      .post(`/api/v1/admin/jobs/${pendingJobId}/approve`)
      .set('x-csrf-token', editorCsrf);
    expect(again.status).toBe(409);
  });

  it('updates job content fields (EDITOR)', async () => {
    const res = await editorAgent
      .patch(`/api/v1/admin/jobs/${pendingJobId}`)
      .set('x-csrf-token', editorCsrf)
      .send({ title: 'Updated Moderation Job Title', employerName: 'Updated Employer' });
    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Updated Moderation Job Title');
  });

  it('bulk approves and rejects with per-id results (EDITOR)', async () => {
    const suffix = randomUUID();
    const jobA = await prisma.job.create({
      data: {
        sourceId,
        sourceExternalId: `bulk-a-${suffix}`,
        canonicalUrl: `https://example.test/bulk-a-${suffix}`,
        slug: `bulk-a-${suffix}`,
        title: 'Bulk Approve Job A',
        employerName: 'Bulk Employer',
        descriptionText: 'Bulk test job A.',
        employmentType: 'FULL_TIME',
        reviewStatus: 'PENDING',
        contentHash: `bulk-a-${suffix}`,
        isDemo: false,
      },
    });
    const jobB = await prisma.job.create({
      data: {
        sourceId,
        sourceExternalId: `bulk-b-${suffix}`,
        canonicalUrl: `https://example.test/bulk-b-${suffix}`,
        slug: `bulk-b-${suffix}`,
        title: 'Bulk Approve Job B',
        employerName: 'Bulk Employer',
        descriptionText: 'Bulk test job B.',
        employmentType: 'CONTRACT',
        reviewStatus: 'PENDING',
        contentHash: `bulk-b-${suffix}`,
        isDemo: false,
      },
    });
    const notFoundId = randomUUID();

    const approve = await editorAgent
      .post('/api/v1/admin/jobs/bulk-approve')
      .set('x-csrf-token', editorCsrf)
      .send({ ids: [jobA.id, jobB.id, pendingJobId, notFoundId] });
    expect(approve.status).toBe(200);
    expect(approve.body.data).toMatchObject({ requested: 4, approved: 2, skipped: 2 });
    const reasons = Object.fromEntries(
      approve.body.data.results.map((r: { id: string; result: string; reason?: string }) => [r.id, r]),
    );
    expect(reasons[jobA.id].result).toBe('approved');
    expect(reasons[pendingJobId]).toMatchObject({ result: 'skipped', reason: 'already_approved' });
    expect(reasons[notFoundId]).toMatchObject({ result: 'skipped', reason: 'not_found' });

    const [a, b] = await Promise.all([
      prisma.job.findUnique({ where: { id: jobA.id }, select: { reviewStatus: true } }),
      prisma.job.findUnique({ where: { id: jobB.id }, select: { reviewStatus: true } }),
    ]);
    expect(a?.reviewStatus).toBe('APPROVED');
    expect(b?.reviewStatus).toBe('APPROVED');

    const approveAudit = await prisma.auditLog.findFirst({
      where: { action: 'job.bulk_approved' },
      orderBy: { createdAt: 'desc' },
    });
    expect(approveAudit?.safeMetadata).toMatchObject({ requested: 4, approved: 2, skipped: 2 });

    const reject = await editorAgent
      .post('/api/v1/admin/jobs/bulk-reject')
      .set('x-csrf-token', editorCsrf)
      .send({ ids: [jobA.id, jobB.id, notFoundId], reason: 'bulk test rejection' });
    expect(reject.status).toBe(200);
    expect(reject.body.data).toMatchObject({ requested: 3, rejected: 2, skipped: 1 });

    const rejectAgain = await editorAgent
      .post('/api/v1/admin/jobs/bulk-reject')
      .set('x-csrf-token', editorCsrf)
      .send({ ids: [jobA.id] });
    expect(rejectAgain.status).toBe(200);
    expect(rejectAgain.body.data).toMatchObject({ requested: 1, rejected: 0, skipped: 1 });
    expect(rejectAgain.body.data.results[0]).toMatchObject({ result: 'skipped', reason: 'already_rejected' });

    const rejectedRows = await prisma.job.findMany({
      where: { id: { in: [jobA.id, jobB.id] } },
      select: { reviewStatus: true },
    });
    expect(rejectedRows.every((j) => j.reviewStatus === 'REJECTED')).toBe(true);

    const empty = await editorAgent
      .post('/api/v1/admin/jobs/bulk-approve')
      .set('x-csrf-token', editorCsrf)
      .send({ ids: [] });
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');

    const tooMany = await editorAgent
      .post('/api/v1/admin/jobs/bulk-approve')
      .set('x-csrf-token', editorCsrf)
      .send({ ids: Array.from({ length: 101 }, () => randomUUID()) });
    expect(tooMany.status).toBe(400);

    const duplicates = await editorAgent
      .post('/api/v1/admin/jobs/bulk-approve')
      .set('x-csrf-token', editorCsrf)
      .send({ ids: [jobB.id, jobB.id] });
    expect(duplicates.status).toBe(400);

    await prisma.auditLog.deleteMany({
      where: { action: { in: ['job.bulk_approved', 'job.bulk_rejected'] } },
    });
  });

  it('lists import runs', async () => {
    const res = await editorAgent.get('/api/v1/admin/import-runs').set('x-csrf-token', editorCsrf);
    expect(res.status).toBe(200);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.meta).toHaveProperty('total');
  });

  it('manages taxonomy (categories + locations)', async () => {
    const cat = await editorAgent
      .post('/api/v1/admin/taxonomy/categories')
      .set('x-csrf-token', editorCsrf)
      .send({ name: `Test Category ${randomUUID()}`, sortOrder: 9999 });
    expect(cat.status).toBe(201);
    const catId = cat.body.data.id;
    expect(cat.body.data.slug).toMatch(/^test-category/);

    const catPatch = await editorAgent
      .patch(`/api/v1/admin/taxonomy/categories/${catId}`)
      .set('x-csrf-token', editorCsrf)
      .send({ isActive: false });
    expect(catPatch.status).toBe(200);

    const loc = await editorAgent
      .post('/api/v1/admin/taxonomy/locations')
      .set('x-csrf-token', editorCsrf)
      .send({ name: `Test Town ${randomUUID()}`, region: 'Oromia' });
    expect(loc.status).toBe(201);
    const locId = loc.body.data.id;

    const locDelete = await editorAgent
      .delete(`/api/v1/admin/taxonomy/locations/${locId}`)
      .set('x-csrf-token', editorCsrf);
    expect(locDelete.status).toBe(200);
    expect(locDelete.body.data.isActive).toBe(false);

    await prisma.jobCategory.delete({ where: { id: catId } });
    await prisma.location.delete({ where: { id: locId } });
  });

  it('creates a new user (ADMIN) and records audit logs', async () => {
    const email = `created-user-${randomUUID()}@test.local`;
    const res = await adminAgent
      .post('/api/v1/admin/users')
      .set('x-csrf-token', adminCsrf)
      .send({ email, role: 'EDITOR', password: 'created-user-pass-123' });
    expect(res.status).toBe(201);
    expect(res.body.data).not.toHaveProperty('passwordHash');

    const audit = await adminAgent
      .get(`/api/v1/admin/audit-logs?entityType=user`)
      .set('x-csrf-token', adminCsrf);
    expect(audit.status).toBe(200);
    expect(audit.body.data.some((l: { action: string }) => l.action === 'user.created')).toBe(true);

    await prisma.user.delete({ where: { id: res.body.data.id } });
  });

  it('logs the editor out and blocks further admin access', async () => {
    const logout = await editorAgent.post('/api/v1/admin/auth/logout').set('x-csrf-token', editorCsrf);
    expect(logout.status).toBe(204);
    const me = await editorAgent.get('/api/v1/admin/auth/me');
    expect(me.status).toBe(401);
  });
});

describe('login rate limiting', () => {
  it('throttles repeated failed login attempts with 429', async () => {
    let sawRateLimit = false;
    for (let i = 0; i < 15; i += 1) {
      const res = await request(app).post('/api/v1/admin/auth/login').send({
        email: `throttle-${i}@test.local`,
        password: 'wrong-password-value',
      });
      if (res.status === 429) {
        sawRateLimit = true;
        break;
      }
    }
    expect(sawRateLimit).toBe(true);
  });
});
