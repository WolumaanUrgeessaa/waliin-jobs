import { describe, expect, it } from 'vitest';
import {
  buildEmployerInvitationUrl,
  createEmployerInvitationToken,
  hashEmployerInvitationToken,
} from '../src/services/employerInvitations.js';

describe('employer invitation token utilities', () => {
  it('generates independent high-entropy URL-safe bearer tokens', () => {
    const first = createEmployerInvitationToken();
    const second = createEmployerInvitationToken();
    expect(first).toMatch(/^[A-Za-z0-9_-]{40,60}$/);
    expect(second).not.toBe(first);
  });

  it('stores a deterministic SHA-256 digest rather than the bearer token', () => {
    const token = createEmployerInvitationToken();
    const digest = hashEmployerInvitationToken(token);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(hashEmployerInvitationToken(token)).toBe(digest);
    expect(digest).not.toBe(token);
  });

  it('places the bearer token in the fragment rather than the request path or query', () => {
    const token = createEmployerInvitationToken();
    const url = new URL(buildEmployerInvitationUrl('https://jobs.example.test/', token));
    expect(url.pathname).toBe('/employer/accept-invitation');
    expect(url.search).toBe('');
    expect(url.hash).toBe(`#token=${token}`);
  });
});
