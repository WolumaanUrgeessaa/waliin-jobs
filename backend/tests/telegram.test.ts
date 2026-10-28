import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomUUID } from 'node:crypto';

vi.hoisted(() => {
  process.env.TELEGRAM_PUBLISHING_ENABLED = 'true';
  process.env.TELEGRAM_BOT_TOKEN = 'TESTTOKEN:secretvalue';
  process.env.TELEGRAM_PUBLISHING_MODE = 'manual_approval';
});

const { prisma } = await import('../src/lib/prisma.js');
const { app } = await import('../src/app.js');
const { formatJobMessage } = await import('../src/telegram/format.js');
const { redactTelegramText, telegramConfig } = await import('../src/telegram/client.js');
const {
  approvePublication,
  cancelPublication,
  checkJobEligibility,
  createPublicationsForJob,
  processPublication,
  retryPublication,
} = await import('../src/telegram/publish.js');

let server: Server;
const createdIds: { jobs: string[]; sources: string[]; channels: string[]; users: string[] } = {
  jobs: [],
  sources: [],
  channels: [],
  users: [],
};

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = req.url ?? '';
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      const send = (status: number, payload: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(payload));
      };
      if (url.endsWith('/getMe')) {
        send(200, { ok: true, result: { id: 1, is_bot: true, username: 'test_bot' } });
        return;
      }
      if (url.endsWith('/getChat')) {
        send(200, { ok: true, result: { id: -100123, type: 'channel', title: 'Test Channel' } });
        return;
      }
      if (url.endsWith('/sendMessage')) {
        let parsed: { chat_id?: string | number } = {};
        try {
          parsed = JSON.parse(body) as { chat_id?: string | number };
        } catch {
          /* ignore */
        }
        const chatId = String(parsed.chat_id ?? '');
        if (chatId === '@bad') {
          send(400, { ok: false, error_code: 400, description: 'Bad Request: chat not found' });
          return;
        }
        if (chatId === '@retry') {
          send(429, {
            ok: false,
            error_code: 429,
            description: 'Too Many Requests: retry after 0',
            parameters: { retry_after: 0 },
          });
          return;
        }
        if (chatId === '@boom') {
          send(500, { ok: false, error_code: 500, description: 'Internal Server Error' });
          return;
        }
        send(200, { ok: true, result: { message_id: 42, chat: { id: 999, type: 'channel' } } });
        return;
      }
      send(404, { ok: false, description: 'not found' });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  process.env.TELEGRAM_API_BASE_URL = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  const prefixes = ['key-', 'api-', 'late-'];
  const channels = await prisma.telegramChannel.findMany({
    where: { channelKey: { startsWith: prefixes[0] } },
    select: { id: true },
  });
  for (const prefix of prefixes.slice(1)) {
    channels.push(
      ...(await prisma.telegramChannel.findMany({ where: { channelKey: { startsWith: prefix } }, select: { id: true } })),
    );
  }
  const allChannelIds = channels.map((c) => c.id);
  await prisma.telegramPublication.deleteMany({ where: { channelId: { in: allChannelIds } } });
  await prisma.telegramChannel.deleteMany({ where: { id: { in: allChannelIds } } });
  await prisma.job.deleteMany({ where: { id: { in: createdIds.jobs } } });
  await prisma.jobSource.deleteMany({ where: { id: { in: createdIds.sources } } });
  await prisma.user.deleteMany({ where: { id: { in: createdIds.users } } });
});

async function createSource() {
  const source = await prisma.jobSource.create({
    data: {
      name: `tg-test-src-${randomUUID()}`,
      baseUrl: 'https://example.test/jobs',
      sourceType: 'MANUAL',
      permissionStatus: 'PERMITTED',
      enabled: false,
    },
  });
  createdIds.sources.push(source.id);
  return source;
}

async function createJob(sourceId: string, overrides: Record<string, unknown> = {}) {
  const suffix = randomUUID().slice(0, 8);
  const job = await prisma.job.create({
    data: {
      sourceId,
      canonicalUrl: `https://example.test/jobs/${suffix}`,
      applyUrl: `https://example.test/jobs/${suffix}/apply`,
      slug: `tg-job-${suffix}`,
      title: 'Software Engineer <script>alert(1)</script>',
      employerName: 'Acme & Co',
      descriptionText: 'Build things. '.repeat(30),
      locationText: 'Addis Ababa',
      employmentType: 'FULL_TIME',
      deadlineAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
      contentHash: `hash-${suffix}`,
      reviewStatus: 'APPROVED',
      status: 'ACTIVE',
      ...overrides,
    },
  });
  createdIds.jobs.push(job.id);
  return job;
}

async function createChannel(overrides: Record<string, unknown> = {}) {
  const channel = await prisma.telegramChannel.create({
    data: {
      channelKey: `key-${randomUUID().slice(0, 8)}`,
      channelId: '@mainchannel',
      name: 'Main',
      enabled: true,
      publishMode: 'MANUAL_APPROVAL',
      ...overrides,
    },
  });
  createdIds.channels.push(channel.id);
  return channel;
}

function requireId(value: string | undefined): string {
  if (!value) throw new Error('expected created publication id');
  return value;
}

async function disableAllChannels(): Promise<void> {
  await prisma.telegramChannel.updateMany({ data: { enabled: false } });
}

describe('telegramConfig placeholder guard', () => {
  it('rejects a .env placeholder token locally with an actionable message (no Telegram call)', () => {
    const original = process.env.TELEGRAM_BOT_TOKEN;
    process.env.TELEGRAM_BOT_TOKEN = 'replace_with_bot_token';
    try {
      expect(() => telegramConfig()).toThrow(/placeholder value.*@BotFather/);
    } finally {
      process.env.TELEGRAM_BOT_TOKEN = original;
    }
    // Real-looking token still accepted after restore.
    expect(() => telegramConfig()).not.toThrow();
  });
});

describe('telegram message formatting', () => {
  it('escapes HTML, includes key fields, and respects the length limit', () => {
    const message = formatJobMessage(
      {
        title: 'Engineer <script>alert(1)</script>',
        employerName: 'Acme & Co',
        locationText: 'Addis Ababa',
        employmentType: 'FULL_TIME',
        descriptionText: 'A & B role',
        deadlineAt: new Date('2026-11-01T00:00:00Z'),
        applyUrl: 'https://example.test/apply?a=1&b=2',
        slug: 'engineer-123',
        sourceName: 'Example Jobs',
      },
      'http://localhost:3000',
    );
    expect(message).toContain('&lt;script&gt;');
    expect(message).not.toContain('<script>');
    expect(message).toContain('Acme &amp; Co');
    expect(message).toContain('Addis Ababa');
    expect(message).toContain('Full-time');
    expect(message).toContain('2026-11-01');
    expect(message).toContain('Example Jobs');
    expect(message).toContain('/jobs/engineer-123');
    expect(message).toContain('View details');
    expect(message).toContain('Apply now');
  });

  it('omits missing optional fields and caps at 4096 characters', () => {
    const message = formatJobMessage(
      {
        title: 'T'.repeat(5000),
        slug: 'x',
      },
      'http://localhost:3000',
    );
    expect(message.length).toBeLessThanOrEqual(4096);
    expect(message).not.toContain('Employer:');
    expect(message).not.toContain('Deadline:');
  });

  it('redacts bot tokens and query strings from error text', () => {
    const redacted = redactTelegramText('error at https://api.telegram.org/bot123456:AAABC/sendMessage?offset=1 failed');
    expect(redacted).not.toContain('123456:AAABC');
    expect(redacted).toContain('[REDACTED');
    expect(redacted).not.toContain('offset=1');
  });
});

describe('eligibility', () => {
  it('skips unapproved, inactive, no-apply-url, past-deadline, demo, and open-duplicate jobs', async () => {
    const source = await createSource();
    const unapproved = await createJob(source.id, { reviewStatus: 'PENDING' });
    expect((await checkJobEligibility(unapproved.id)).reason).toBe('NOT_APPROVED');

    const inactive = await createJob(source.id, { status: 'EXPIRED' });
    expect((await checkJobEligibility(inactive.id)).reason).toBe('NOT_ACTIVE');

    const noApply = await createJob(source.id, { applyUrl: null });
    expect((await checkJobEligibility(noApply.id)).reason).toBe('MISSING_APPLY_URL');

    const past = await createJob(source.id, { deadlineAt: new Date(Date.now() - 1000) });
    expect((await checkJobEligibility(past.id)).reason).toBe('DEADLINE_PASSED');

    const demo = await createJob(source.id, { isDemo: true });
    expect((await checkJobEligibility(demo.id)).reason).toBe('DEMO_JOB');

    const dupA = await createJob(source.id);
    const dupB = await createJob(source.id);
    await prisma.jobDuplicateCandidate.create({
      data: {
        jobId: dupA.id,
        possibleDuplicateJobId: dupB.id,
        score: 0.9,
        reason: 'test',
        status: 'OPEN',
      },
    });
    expect((await checkJobEligibility(dupA.id)).reason).toBe('OPEN_DUPLICATE');
    expect((await checkJobEligibility(dupB.id)).reason).toBe('OPEN_DUPLICATE');

    const ok = await createJob(source.id);
    expect((await checkJobEligibility(ok.id)).eligible).toBe(true);
  });
});

describe('publication creation (modes, idempotency, no backfill)', () => {
  it('creates PENDING for MANUAL_APPROVAL and QUEUED for AUTOMATIC; never duplicates a version', async () => {
    await disableAllChannels();
    const source = await createSource();
    const job = await createJob(source.id);
    const manual = await createChannel({ publishMode: 'MANUAL_APPROVAL' });
    const auto = await createChannel({ publishMode: 'AUTOMATIC' });

    const first = await createPublicationsForJob(job.id);
    expect(first.created).toHaveLength(2);
    expect(first.queued).toHaveLength(1);

    const manualPub = await prisma.telegramPublication.findFirst({ where: { channelId: manual.id, jobId: job.id } });
    const autoPub = await prisma.telegramPublication.findFirst({ where: { channelId: auto.id, jobId: job.id } });
    expect(manualPub?.status).toBe('PENDING');
    expect(autoPub?.status).toBe('QUEUED');

    const second = await createPublicationsForJob(job.id);
    expect(second.created).toHaveLength(0);
    expect(second.skipped.every((s) => s.reason === 'ALREADY_PUBLISHED_VERSION')).toBe(true);
  });

  it('skips DISABLED-mode channels and does not backfill when a channel is added later', async () => {
    await disableAllChannels();
    const source = await createSource();
    const job = await createJob(source.id);
    const disabled = await createChannel({ publishMode: 'DISABLED' });

    const result = await createPublicationsForJob(job.id);
    expect(result.skipped.some((s) => s.channelId === disabled.id && s.reason === 'CHANNEL_DISABLED_MODE')).toBe(true);
    const existing = await prisma.telegramPublication.findMany({ where: { channelId: disabled.id } });
    expect(existing).toHaveLength(0);

    // New AUTOMATIC channel must not sweep historical approved jobs on its own.
    await createChannel({ publishMode: 'AUTOMATIC', channelKey: `late-${randomUUID().slice(0, 8)}` });
    const after = await prisma.telegramPublication.findMany({ where: { jobId: job.id } });
    expect(after).toHaveLength(result.created.length);
  });
});

describe('processPublication', () => {
  it('posts successfully and records message/chat IDs without leaking the token', async () => {
    await disableAllChannels();
    const source = await createSource();
    const job = await createJob(source.id);
    await createChannel({ publishMode: 'AUTOMATIC' });
    const { created } = await createPublicationsForJob(job.id);
    expect(created).toHaveLength(1);

    const result = await processPublication(requireId(created[0]));
    expect(result.status).toBe('POSTED');

    const pub = await prisma.telegramPublication.findUniqueOrThrow({ where: { id: requireId(created[0]) } });
    expect(pub.telegramMessageId).toBe('42');
    expect(pub.chatId).toBe('999');
    expect(pub.postedAt).not.toBeNull();
    expect(pub.lastErrorCode).toBeNull();
    expect(pub.lastErrorMessage).toBeNull();
    expect(JSON.stringify(pub)).not.toContain('TESTTOKEN');
    expect(JSON.stringify(pub)).not.toContain('secretvalue');
  });

  it('marks permanent 400 errors FAILED with sanitized message', async () => {
    await disableAllChannels();
    const source = await createSource();
    const job = await createJob(source.id);
    await createChannel({ channelId: '@bad', publishMode: 'AUTOMATIC' });
    const { created } = await createPublicationsForJob(job.id);
    expect(created).toHaveLength(1);

    const result = await processPublication(requireId(created[0]));
    expect(result.status).toBe('FAILED');

    const pub = await prisma.telegramPublication.findUniqueOrThrow({ where: { id: requireId(created[0]) } });
    expect(pub.status).toBe('FAILED');
    expect(pub.lastErrorCode).toBe('400');
    expect(pub.lastErrorMessage).toContain('chat not found');
    expect(pub.lastErrorMessage).not.toContain('TESTTOKEN');
  });

  it('throws (for queue retry) on transient 429 and keeps status QUEUED', async () => {
    await disableAllChannels();
    const source = await createSource();
    const job = await createJob(source.id);
    await createChannel({ channelId: '@retry', publishMode: 'AUTOMATIC' });
    const { created } = await createPublicationsForJob(job.id);

    await expect(processPublication(requireId(created[0]))).rejects.toThrow(/429|Too Many/);
    const pub = await prisma.telegramPublication.findUniqueOrThrow({ where: { id: requireId(created[0]) } });
    expect(pub.status).toBe('QUEUED');
    expect(pub.lastErrorCode).toBe('429');
  });

  it('skips publications that are not QUEUED', async () => {
    await disableAllChannels();
    const source = await createSource();
    const job = await createJob(source.id);
    await createChannel({ publishMode: 'MANUAL_APPROVAL' });
    const { created } = await createPublicationsForJob(job.id);
    const result = await processPublication(requireId(created[0]));
    expect(result.status).toBe('PENDING');
  });
});

describe('approve / retry / cancel', () => {
  it('approves PENDING once, retries FAILED, cancels PENDING', async () => {
    await disableAllChannels();
    const source = await createSource();
    const job = await createJob(source.id);
    await createChannel({ publishMode: 'MANUAL_APPROVAL' });
    const { created } = await createPublicationsForJob(job.id);
    const pubId = requireId(created[0]);

    const approved = await approvePublication(pubId);
    expect(approved.status).toBe('QUEUED');
    await expect(approvePublication(pubId)).rejects.toThrow(/Cannot approve/);

    // Force a FAILED state, then retry.
    await prisma.telegramPublication.update({ where: { id: pubId }, data: { status: 'FAILED' } });
    const retried = await retryPublication(pubId);
    expect(retried.status).toBe('QUEUED');

    await prisma.telegramPublication.update({ where: { id: pubId }, data: { status: 'PENDING' } });
    const cancelled = await cancelPublication(pubId);
    expect(cancelled.status).toBe('CANCELLED');
    await expect(cancelPublication(pubId)).rejects.toThrow(/Cannot cancel/);
  });
});

describe('admin telegram API', () => {
  const ADMIN_EMAIL = process.env.ADMIN_BOOTSTRAP_EMAIL ?? 'admin@example.com';
  const ADMIN_PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? 'replace_me_before_setup';

  function extractCsrf(res: request.Response): string {
    const setCookies = res.headers['set-cookie'] as unknown as string[] | undefined;
    const csrfCookie = setCookies?.find((c) => c.startsWith('wj_csrf='));
    const value = csrfCookie?.split(';')[0]?.split('=')[1];
    if (!value) throw new Error('wj_csrf cookie not set on login');
    return decodeURIComponent(value);
  }

  async function loginAs(role: 'ADMIN' | 'EDITOR') {
    if (role === 'ADMIN') {
      const agent = request.agent(app);
      const login = await agent.post('/api/v1/admin/auth/login').send({
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
      });
      expect(login.status).toBe(200);
      return { agent, csrf: extractCsrf(login) };
    }
    const email = `tg-editor-${randomUUID().slice(0, 8)}@example.com`;
    const user = await prisma.user.create({
      data: {
        email,
        name: 'TG Editor',
        passwordHash: await import('../src/lib/password.js').then((m) => m.hashPassword('editor-test-password-1')),
        role: 'EDITOR',
        isActive: true,
      },
    });
    createdIds.users.push(user.id);
    const agent = request.agent(app);
    const login = await agent.post('/api/v1/admin/auth/login').send({
      email,
      password: 'editor-test-password-1',
    });
    expect(login.status).toBe(200);
    return { agent, csrf: extractCsrf(login) };
  }

  it('rejects unauthenticated requests', async () => {
    const res = await request(app).get('/api/v1/admin/telegram');
    expect(res.status).toBe(401);
  });

  it('returns config without exposing the bot token; rejects missing CSRF; editors forbidden', async () => {
    const { agent } = await loginAs('ADMIN');
    const res = await agent.get('/api/v1/admin/telegram');
    expect(res.status).toBe(200);
    expect(res.text).not.toContain('TESTTOKEN');
    expect(res.text).not.toContain('secretvalue');
    expect(res.body.data.tokenConfigured).toBe(true);

    const noCsrf = await agent.post('/api/v1/admin/telegram/channels').send({ channelKey: 'x', channelId: '@x' });
    expect(noCsrf.status).toBe(403);

    const editor = await loginAs('EDITOR');
    const forbidden = await editor.agent.get('/api/v1/admin/telegram');
    expect(forbidden.status).toBe(403);
  });

  it('creates/updates channels, tests connection, previews, publishes, and lists history', async () => {
    await disableAllChannels();
    const { agent, csrf } = await loginAs('ADMIN');

    const createRes = await agent
      .post('/api/v1/admin/telegram/channels')
      .set('x-csrf-token', csrf)
      .send({
        channelKey: `api-${randomUUID().slice(0, 8)}`,
        channelId: '@mainchannel',
        name: 'API Channel',
        publishMode: 'MANUAL_APPROVAL',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.publishMode).toBe('MANUAL_APPROVAL');
    const channelId = createRes.body.data.id as string;

    const testRes = await agent.post(`/api/v1/admin/telegram/channels/${channelId}/test`).set('x-csrf-token', csrf);
    expect(testRes.status).toBe(200);
    expect(testRes.body.data.botUsername).toBe('test_bot');

    const patchRes = await agent
      .patch(`/api/v1/admin/telegram/channels/${channelId}`)
      .set('x-csrf-token', csrf)
      .send({ publishMode: 'AUTOMATIC', enabled: true });
    expect(patchRes.status).toBe(200);

    const source = await createSource();
    const job = await createJob(source.id);

    const previewRes = await agent.get(`/api/v1/admin/telegram/preview/${job.id}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.message).toContain('&lt;script&gt;');

    const publishRes = await agent
      .post(`/api/v1/admin/telegram/jobs/${job.id}/publish`)
      .set('x-csrf-token', csrf);
    expect(publishRes.status).toBe(201);
    expect(publishRes.body.data.created).toHaveLength(1);
    expect(publishRes.body.data.queued).toHaveLength(1);

    const pubId = publishRes.body.data.created[0] as string;
    const approveRes = await agent
      .post(`/api/v1/admin/telegram/publications/${pubId}/approve`)
      .set('x-csrf-token', csrf);
    // Already QUEUED from AUTOMATIC mode → 409 guard.
    expect([200, 409]).toContain(approveRes.status);

    const listRes = await agent.get('/api/v1/admin/telegram/publications?pageSize=100');
    expect(listRes.status).toBe(200);
    expect(listRes.text).not.toContain('TESTTOKEN');
    expect(listRes.text).not.toContain('secretvalue');
    expect((listRes.body.data as Array<{ id: string }>).some((p) => p.id === pubId)).toBe(true);
  });
});
