import { env, type Env } from '../config/env.js';

export class ResendEmailError extends Error {
  constructor(
    readonly statusCode: number,
    readonly retryable: boolean,
  ) {
    super(`RESEND_HTTP_${statusCode}`);
    this.name = 'ResendEmailError';
  }
}

type ResendSettings = Pick<Env, 'EMAIL_ENABLED' | 'RESEND_API_KEY' | 'EMAIL_FROM'>;

type ResendEmail = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
  from?: string;
};

export function formatEmailFrom(senderName: string, senderEmail: string, fallback = env.EMAIL_FROM): string {
  const configuredAddress = senderEmail.trim();
  const address = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(configuredAddress)
    ? configuredAddress
    : fallback;
  if (!address) throw new ResendEmailError(503, false);
  const name = senderName.replace(/[\r\n<>"\\]/g, '').trim().slice(0, 100);
  return name ? `${name} <${address}>` : address;
}

export async function sendResendEmail(
  message: ResendEmail,
  settings: ResendSettings = env,
): Promise<void> {
  if (!settings.EMAIL_ENABLED || !settings.RESEND_API_KEY || !settings.EMAIL_FROM) {
    throw new ResendEmailError(503, false);
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': message.idempotencyKey,
      'User-Agent': 'waliin-jobs/1.0',
    },
    body: JSON.stringify({
      from: message.from ?? settings.EMAIL_FROM,
      to: [message.to],
      subject: message.subject.replace(/[\r\n]+/g, ' ').slice(0, 200) || 'Waliin Jobs update',
      text: message.text,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new ResendEmailError(response.status, response.status === 429 || response.status >= 500);
  }
}
