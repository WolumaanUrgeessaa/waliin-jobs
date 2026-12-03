import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { envMock, prismaMock, auditMock } = vi.hoisted(() => ({
  envMock: { EMAIL_ENABLED: true },
  prismaMock: {
    applicationNotificationOutbox: {
      count: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
  },
  auditMock: vi.fn(),
}));

vi.mock('../src/config/env.js', () => ({ env: envMock }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: prismaMock }));
vi.mock('../src/utils/audit.js', () => ({ writeAuditLog: auditMock }));

import { adminEmailDeliveriesRouter } from '../src/routes/admin/emailDeliveries.js';

const applicationId = '8c140eb7-8cc0-4bd6-97b7-9ed67e7b86ba';
const outboxId = 'c90b530d-4190-4ff6-bc73-76bb61785ad2';

type RouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function getHandler(path: string): RouteHandler {
  const router = adminEmailDeliveriesRouter as unknown as {
    stack: Array<{ route?: { path: string; stack: Array<{ handle: RouteHandler }> } }>;
  };
  const route = router.stack.find((layer) => layer.route?.path === path)?.route;
  if (!route) throw new Error(`Route ${path} not found`);
  return route.stack.at(-1)!.handle;
}

function responseMock() {
  const response = {
    status: vi.fn((statusCode: number) => statusCode),
    json: vi.fn((body: unknown) => body),
  };
  return response;
}

async function invoke(handler: RouteHandler, input: { params?: Record<string, string>; query?: Record<string, string> } = {}) {
  const req = { params: input.params ?? {}, query: input.query ?? {}, user: { id: 'admin-1', role: 'ADMIN' } } as unknown as Request;
  const res = responseMock();
  const next = vi.fn();
  await handler(req, res as unknown as Response, next);
  return { res, next };
}

describe('admin email delivery failure API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    envMock.EMAIL_ENABLED = true;
    prismaMock.applicationNotificationOutbox.count.mockResolvedValue(1);
    prismaMock.applicationNotificationOutbox.findMany.mockResolvedValue([{
      id: outboxId,
      applicationId,
      type: 'APPLICATION_SUBMITTED',
      title: 'Application submitted',
      emailAttempts: 8,
      emailRetryGeneration: 0,
      emailFirstAttemptAt: new Date(),
      emailLastError: 'RESEND_HTTP_503',
      createdAt: new Date(),
      recipient: { name: 'Candidate', email: 'candidate@example.com' },
      application: { referenceNumber: 'WJ-123', job: { title: 'Analyst' } },
    }]);
    prismaMock.applicationNotificationOutbox.findFirst.mockResolvedValue({
      emailAttempts: 8,
      emailRetryGeneration: 2,
      emailFirstAttemptAt: new Date(Date.now() - 60 * 60 * 1000),
      emailLastError: 'RESEND_HTTP_503',
      application: { referenceNumber: 'WJ-123' },
    });
    prismaMock.applicationNotificationOutbox.updateMany.mockResolvedValue({ count: 1 });
  });

  it('returns masked recipient addresses and only terminal failures', async () => {
    const { res, next } = await invoke(getHandler('/'));

    expect(next).not.toHaveBeenCalled();
    const body = res.json.mock.calls[0]?.[0] as { data: Array<Record<string, unknown>>; meta: { total: number } };
    expect(body.meta.total).toBe(1);
    expect(body.data[0]?.recipientEmailMasked).toBe('ca***@example.com');
    expect(body.data[0]).not.toHaveProperty('recipient');
    expect(prismaMock.applicationNotificationOutbox.findMany.mock.calls[0]?.[0]?.where).toEqual({ emailStatus: 'FAILED' });
  });

  it('retries within the idempotency window using the same generation', async () => {
    const { res, next } = await invoke(getHandler('/:id/retry'), { params: { id: outboxId } });

    expect(next).not.toHaveBeenCalled();
    const update = prismaMock.applicationNotificationOutbox.updateMany.mock.calls[0]?.[0];
    expect(update.where).toEqual(expect.objectContaining({ emailStatus: 'FAILED', emailRetryGeneration: 2 }));
    expect(update.data).toEqual(expect.objectContaining({ emailStatus: 'PENDING', emailAttempts: 0 }));
    expect(update.data).not.toHaveProperty('emailRetryGeneration');
    expect(update.data.emailFirstAttemptAt).toBeInstanceOf(Date);
    expect(res.json.mock.calls[0]?.[0]).toEqual({ data: { id: outboxId, status: 'PENDING', retryMayDuplicate: false } });
    expect(auditMock).toHaveBeenCalledWith(expect.objectContaining({ action: 'application.email_delivery_retried' }));
  });

  it('rotates the provider idempotency key after the old window expires and flags possible duplication', async () => {
    prismaMock.applicationNotificationOutbox.findFirst.mockResolvedValueOnce({
      emailAttempts: 8,
      emailRetryGeneration: 2,
      emailFirstAttemptAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
      emailLastError: 'IDEMPOTENCY_WINDOW_EXPIRED',
      application: { referenceNumber: 'WJ-123' },
    });

    const { res, next } = await invoke(getHandler('/:id/retry'), { params: { id: outboxId } });

    expect(next).not.toHaveBeenCalled();
    const update = prismaMock.applicationNotificationOutbox.updateMany.mock.calls[0]?.[0];
    expect(update.data.emailFirstAttemptAt).toBeNull();
    expect(update.data.emailRetryGeneration).toEqual({ increment: 1 });
    expect(res.json.mock.calls[0]?.[0]).toEqual({ data: { id: outboxId, status: 'PENDING', retryMayDuplicate: true } });
  });

  it('rotates the key after a definitive provider 4xx rejection without claiming duplicate risk', async () => {
    prismaMock.applicationNotificationOutbox.findFirst.mockResolvedValueOnce({
      emailAttempts: 1,
      emailRetryGeneration: 2,
      emailFirstAttemptAt: new Date(),
      emailLastError: 'RESEND_HTTP_422',
      application: { referenceNumber: 'WJ-123' },
    });

    const { res, next } = await invoke(getHandler('/:id/retry'), { params: { id: outboxId } });

    expect(next).not.toHaveBeenCalled();
    const update = prismaMock.applicationNotificationOutbox.updateMany.mock.calls[0]?.[0];
    expect(update.data.emailRetryGeneration).toEqual({ increment: 1 });
    expect(res.json.mock.calls[0]?.[0]).toEqual({ data: { id: outboxId, status: 'PENDING', retryMayDuplicate: false } });
  });

  it('refuses manual retry while email is disabled', async () => {
    envMock.EMAIL_ENABLED = false;
    const { next } = await invoke(getHandler('/:id/retry'), { params: { id: outboxId } });

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'EMAIL_DELIVERY_DISABLED' }));
    expect(prismaMock.applicationNotificationOutbox.findFirst).not.toHaveBeenCalled();
  });
});
