import { beforeEach, describe, expect, it, vi } from 'vitest';

const { envMock, prismaMock } = vi.hoisted(() => ({
  envMock: {
    EMAIL_ENABLED: true,
    RESEND_API_KEY: 're_test_key_not_real',
    EMAIL_FROM: 'jobs@example.com',
    WEB_BASE_URL: 'https://jobs.example.com',
  },
  prismaMock: {
    $transaction: vi.fn(),
    applicationNotificationOutbox: {
      updateMany: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    applicationReminder: { findUnique: vi.fn() },
    applicationNotificationPreference: { findUnique: vi.fn().mockResolvedValue(null) },
    systemSetting: { findUnique: vi.fn().mockResolvedValue(null) },
  },
}));

vi.mock('../src/config/env.js', () => ({ env: envMock }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: prismaMock }));

import { processApplicationEmailOutboxBatch } from '../src/services/applicationEmailOutbox.js';

const eventId = 'c90b530d-4190-4ff6-bc73-76bb61785ad2';

function setupClaim(reminderId: string | null = null) {
  const txOutbox = {
    findUnique: vi.fn()
      .mockResolvedValueOnce({
        emailStatus: 'PENDING',
        emailAvailableAt: new Date(0),
        emailLockedAt: null,
        emailFirstAttemptAt: null,
        emailAttempts: 0,
        emailRetryGeneration: 0,
      })
      .mockResolvedValueOnce({
        id: eventId,
        reminderId,
        emailRetryGeneration: 0,
        title: 'Application submitted',
        body: 'Your application was submitted.',
        href: `/career/applications/${eventId}`,
        recipient: { id: 'candidate-1', email: 'candidate@example.com' },
      }),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  prismaMock.$transaction.mockImplementation(async (callback) => callback({ applicationNotificationOutbox: txOutbox }));
  prismaMock.applicationNotificationOutbox.findMany.mockResolvedValue([{ id: eventId }]);
  prismaMock.applicationReminder.findUnique.mockResolvedValue({ status: 'PENDING' });
  return txOutbox;
}

function installSuccessfulFetch() {
  const fetchMock = vi.fn().mockResolvedValue(new Response('{"id":"email-1"}', { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('application email outbox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', vi.fn());
    envMock.EMAIL_ENABLED = true;
    prismaMock.applicationNotificationOutbox.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.applicationNotificationOutbox.findMany.mockResolvedValue([]);
    prismaMock.applicationNotificationOutbox.findUnique.mockResolvedValue(null);
    prismaMock.applicationReminder.findUnique.mockResolvedValue({ status: 'PENDING' });
    prismaMock.systemSetting.findUnique.mockResolvedValue(null);
  });

  it('sends a due email and marks only the email channel SENT', async () => {
    setupClaim();
    prismaMock.applicationNotificationOutbox.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });
    const fetchMock = installSuccessfulFetch();

    const result = await processApplicationEmailOutboxBatch();

    expect(result).toEqual({ sent: 1, failed: 0, skipped: 0 });
    expect(prismaMock.applicationNotificationOutbox.findMany.mock.calls[0]?.[0]?.where).not.toHaveProperty('status');
    const body = JSON.parse(String((fetchMock.mock.calls[0]?.[1] as RequestInit).body));
    expect(body.to).toEqual(['candidate@example.com']);
    expect(body.text).toContain('https://jobs.example.com/career/applications/');
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get('Idempotency-Key')).toBe(`waliin-application-notification/${eventId}/0`);
    const updateCall = prismaMock.applicationNotificationOutbox.updateMany.mock.calls.at(-1)?.[0];
    expect(updateCall?.data).toEqual(expect.objectContaining({ emailStatus: 'SENT' }));
    expect(updateCall?.where).toEqual(expect.objectContaining({ emailStatus: 'PROCESSING' }));
  });

  it('records a retryable provider failure without storing response details', async () => {
    setupClaim();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private provider response body', { status: 503 })));
    prismaMock.applicationNotificationOutbox.findUnique.mockResolvedValue({
      emailStatus: 'PROCESSING',
      emailAttempts: 1,
      emailLockedAt: new Date(),
    });

    const result = await processApplicationEmailOutboxBatch();

    expect(result).toEqual({ sent: 0, failed: 1, skipped: 0 });
    const failureUpdate = prismaMock.applicationNotificationOutbox.updateMany.mock.calls.at(-1)?.[0];
    expect(failureUpdate?.data).toEqual(expect.objectContaining({
      emailStatus: 'PENDING',
      emailLastError: 'RESEND_HTTP_503',
    }));
    expect(failureUpdate?.data.emailAvailableAt).toBeInstanceOf(Date);
    expect(JSON.stringify(failureUpdate?.data)).not.toContain('private provider response body');
  });

  it('cancels reminder email when its reminder is no longer pending', async () => {
    setupClaim('reminder-1');
    prismaMock.applicationReminder.findUnique.mockResolvedValue({ status: 'CANCELLED' });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const result = await processApplicationEmailOutboxBatch();

    expect(result).toEqual({ sent: 0, failed: 0, skipped: 1 });
    expect(fetchMock).not.toHaveBeenCalled();
    const updateCall = prismaMock.applicationNotificationOutbox.updateMany.mock.calls.at(-1)?.[0];
    expect(updateCall?.data).toEqual(expect.objectContaining({ emailStatus: 'CANCELLED', emailLastError: 'REMINDER_NOT_PENDING' }));
  });

  it('does not query or send while email is disabled', async () => {
    envMock.EMAIL_ENABLED = false;

    const result = await processApplicationEmailOutboxBatch();

    expect(result).toEqual({ sent: 0, failed: 0, skipped: 0 });
    expect(prismaMock.applicationNotificationOutbox.findMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
