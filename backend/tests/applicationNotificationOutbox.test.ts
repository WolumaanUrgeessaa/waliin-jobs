import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    $transaction: vi.fn(),
    applicationNotificationOutbox: { findMany: vi.fn(), createMany: vi.fn() },
    applicationNotificationPreference: { findUnique: vi.fn() },
    interview: { findMany: vi.fn() },
  },
}));

vi.mock('../src/config/env.js', () => ({ env: { EMAIL_ENABLED: false } }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: prismaMock }));

import { enqueueUpcomingInterviewNotifications, processApplicationNotificationOutboxBatch } from '../src/services/applicationNotificationOutbox.js';

type MockEvent = {
  id: string;
  recipientUserId: string;
  applicationId: string;
  reminderId: string | null;
  type: string;
  title: string;
  body: string;
  href: string;
  payload: null;
};

const event: MockEvent = {
  id: 'outbox-1',
  recipientUserId: 'candidate-1',
  applicationId: 'application-1',
  reminderId: null,
  type: 'APPLICATION_SUBMITTED',
  title: 'Application submitted',
  body: 'Your application was submitted.',
  href: '/career/applications/application-1',
  payload: null,
};

function makeTransaction(eventRow: MockEvent = event, reminderStatus: string | null = null) {
  return {
    applicationNotificationOutbox: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUnique: vi.fn().mockResolvedValue(eventRow),
      update: vi.fn().mockResolvedValue({}),
    },
    applicationReminder: {
      findUnique: vi.fn().mockResolvedValue(reminderStatus ? { status: reminderStatus } : null),
    },
    applicationNotification: {
      upsert: vi.fn().mockResolvedValue({}),
    },
    applicationNotificationPreference: { findUnique: vi.fn().mockResolvedValue(null) },
  };
}

function useTransaction(transaction: ReturnType<typeof makeTransaction>) {
  prismaMock.$transaction.mockImplementation(async (callback) => callback(transaction));
}

describe('application notification outbox delivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.interview.findMany.mockResolvedValue([]);
    prismaMock.applicationNotificationOutbox.createMany.mockResolvedValue({ count: 0 });
    prismaMock.applicationNotificationPreference.findUnique.mockResolvedValue(null);
  });

  it('queues one stable, duplicate-safe reminder for each upcoming interview', async () => {
    const now = new Date('2026-11-28T10:00:00.000Z');
    const startsAt = new Date('2026-11-29T09:00:00.000Z');
    prismaMock.interview.findMany.mockResolvedValue([{
      id: 'interview-1', startsAt, timezone: 'Africa/Addis_Ababa', title: 'First interview', applicationId: 'application-1',
      application: { profile: { userId: 'candidate-1' }, job: { title: 'Engineer' } },
    }]);
    prismaMock.applicationNotificationOutbox.createMany.mockResolvedValue({ count: 1 });

    const count = await enqueueUpcomingInterviewNotifications(now);

    expect(count).toBe(1);
    expect(prismaMock.applicationNotificationOutbox.createMany).toHaveBeenCalledWith(expect.objectContaining({
      skipDuplicates: true,
      data: [expect.objectContaining({
        type: 'UPCOMING_INTERVIEW',
        recipientUserId: 'candidate-1',
        dedupeKey: `interview:interview-1:upcoming:${startsAt.toISOString()}`,
      })],
    }));
  });

  it('writes an in-app notification and marks the outbox row delivered atomically', async () => {
    const transaction = makeTransaction();
    prismaMock.applicationNotificationOutbox.findMany.mockResolvedValue([{ id: event.id }]);
    useTransaction(transaction);

    const result = await processApplicationNotificationOutboxBatch();

    expect(transaction.applicationNotificationOutbox.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: event.id, status: 'PENDING' }),
    }));
    expect(transaction.applicationNotification.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { outboxId: event.id },
      create: expect.objectContaining({ recipientUserId: event.recipientUserId, title: event.title }),
    }));
    expect(transaction.applicationNotificationOutbox.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: event.id },
      data: expect.objectContaining({ status: 'DELIVERED' }),
    }));
    expect(result).toEqual({ delivered: 1, cancelled: 0, failed: 0 });
  });

  it('cancels a due reminder instead of notifying when the reminder is no longer pending', async () => {
    const reminderEvent = { ...event, type: 'REMINDER_DUE', reminderId: 'reminder-1' };
    const transaction = makeTransaction(reminderEvent, 'CANCELLED');
    prismaMock.applicationNotificationOutbox.findMany.mockResolvedValue([{ id: reminderEvent.id }]);
    useTransaction(transaction);

    const result = await processApplicationNotificationOutboxBatch();

    expect(transaction.applicationNotification.upsert).not.toHaveBeenCalled();
    expect(transaction.applicationNotificationOutbox.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'CANCELLED' }),
    }));
    expect(result).toEqual({ delivered: 0, cancelled: 1, failed: 0 });
  });

  it('cancels an in-app notification when the recipient disabled its category', async () => {
    const transaction = makeTransaction();
    transaction.applicationNotificationPreference.findUnique.mockResolvedValue({ applicationUpdates: false, interviews: true, reminders: true });
    prismaMock.applicationNotificationOutbox.findMany.mockResolvedValue([{ id: event.id }]);
    useTransaction(transaction);

    const result = await processApplicationNotificationOutboxBatch();

    expect(transaction.applicationNotification.upsert).not.toHaveBeenCalled();
    expect(transaction.applicationNotificationOutbox.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED', lastError: 'DISABLED_BY_RECIPIENT_PREFERENCE' }) }));
    expect(result).toEqual({ delivered: 0, cancelled: 1, failed: 0 });
  });

  it('records a bounded retry without exposing a provider error message', async () => {
    const deliveryTransaction = makeTransaction();
    deliveryTransaction.applicationNotification.upsert.mockRejectedValue(new Error('private provider detail'));
    const failureTransaction = {
      applicationNotificationOutbox: {
        findUnique: vi.fn().mockResolvedValue({ status: 'PENDING', attempts: 0 }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prismaMock.applicationNotificationOutbox.findMany.mockResolvedValue([{ id: event.id }]);
    prismaMock.$transaction
      .mockImplementationOnce(async (callback) => callback(deliveryTransaction))
      .mockImplementationOnce(async (callback) => callback(failureTransaction));

    const result = await processApplicationNotificationOutboxBatch();

    const retryData = failureTransaction.applicationNotificationOutbox.updateMany.mock.calls[0]?.[0]?.data;
    expect(retryData).toEqual(expect.objectContaining({ status: 'PENDING', attempts: 1, lastError: 'Error' }));
    expect(retryData?.availableAt).toBeInstanceOf(Date);
    expect(retryData?.lastError).not.toContain('private provider detail');
    expect(result).toEqual({ delivered: 0, cancelled: 0, failed: 1 });
  });
});
