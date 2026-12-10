import { createHash, randomBytes } from 'node:crypto';

export const EMPLOYER_INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createEmployerInvitationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashEmployerInvitationToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Keep bearer tokens in the URL fragment so browsers do not send them in HTTP requests or Referer headers. */
export function buildEmployerInvitationUrl(webBaseUrl: string, token: string): string {
  const url = new URL('/employer/accept-invitation', webBaseUrl);
  url.hash = new URLSearchParams({ token }).toString();
  return url.toString();
}
