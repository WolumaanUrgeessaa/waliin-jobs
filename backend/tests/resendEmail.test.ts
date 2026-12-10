import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatEmailFrom, ResendEmailError, sendResendEmail } from '../src/services/resendEmail.js';

const settings = {
  EMAIL_ENABLED: true,
  RESEND_API_KEY: 're_test_key_not_real',
  EMAIL_FROM: 'jobs@example.com',
};
const message = {
  to: 'candidate@example.com',
  subject: 'Application submitted',
  text: 'Your application was submitted.',
  idempotencyKey: 'waliin-application-notification/notification-1',
};

afterEach(() => vi.unstubAllGlobals());

describe('Resend email adapter', () => {
  it('sends the configured message with bearer auth, User-Agent, and a stable idempotency key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"id":"email-1"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await sendResendEmail(message, settings);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('https://api.resend.com/emails', expect.objectContaining({ method: 'POST' }));
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = new Headers(request.headers);
    expect(headers.get('Authorization')).toBe('Bearer re_test_key_not_real');
    expect(headers.get('User-Agent')).toBe('waliin-jobs/1.0');
    expect(headers.get('Idempotency-Key')).toBe(message.idempotencyKey);
    expect(JSON.parse(String(request.body))).toEqual({
      from: 'jobs@example.com',
      to: ['candidate@example.com'],
      subject: 'Application submitted',
      text: 'Your application was submitted.',
    });
  });

  it('does not attempt a send when email is disabled or unconfigured', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendResendEmail(message, { ...settings, EMAIL_ENABLED: false })).rejects.toMatchObject({
      name: 'ResendEmailError',
      statusCode: 503,
      retryable: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails safely when both configured sender addresses are missing', () => {
    expect(() => formatEmailFrom('Waliin Jobs', '', '')).toThrow(ResendEmailError);
  });

  it('treats rate limits and server failures as retryable but rejects other provider errors permanently', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('private provider detail', { status: 429 }))
      .mockResolvedValueOnce(new Response('private provider detail', { status: 500 }))
      .mockResolvedValueOnce(new Response('private provider detail', { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(sendResendEmail(message, settings)).rejects.toMatchObject({
      name: 'ResendEmailError',
      statusCode: 429,
      retryable: true,
    });
    await expect(sendResendEmail(message, settings)).rejects.toMatchObject({
      name: 'ResendEmailError',
      statusCode: 500,
      retryable: true,
    });
    const error = await sendResendEmail(message, settings).then(() => null, (reason: unknown) => reason);
    expect(error).toBeInstanceOf(ResendEmailError);
    expect((error as Error).message).not.toContain('private provider detail');
    expect(error).toMatchObject({
      name: 'ResendEmailError',
      statusCode: 422,
      retryable: false,
    });
  });
});
