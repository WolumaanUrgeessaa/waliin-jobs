import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

const baseEnvironment = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/waliin_jobs?schema=public',
  REDIS_URL: 'redis://localhost:6379',
  SESSION_SECRET: 'test-only-session-secret-value-that-is-long-enough',
  ADMIN_BOOTSTRAP_PASSWORD: 'test-only-bootstrap-password',
};

describe('email environment configuration', () => {
  it('accepts blank email settings when the feature is disabled', () => {
    const config = loadEnv({
      ...baseEnvironment,
      EMAIL_ENABLED: 'false',
      RESEND_API_KEY: '',
      EMAIL_FROM: '',
    });

    expect(config.EMAIL_ENABLED).toBe(false);
    expect(config.RESEND_API_KEY).toBe('');
    expect(config.EMAIL_FROM).toBeUndefined();
  });

  it('requires both a Resend API key and a valid sender when enabled', () => {
    expect(() => loadEnv({
      ...baseEnvironment,
      EMAIL_ENABLED: 'true',
      RESEND_API_KEY: '',
      EMAIL_FROM: 'jobs@example.com',
    })).toThrow('RESEND_API_KEY and EMAIL_FROM are required');

    const config = loadEnv({
      ...baseEnvironment,
      EMAIL_ENABLED: 'true',
      RESEND_API_KEY: 're_test_key',
      EMAIL_FROM: 'jobs@example.com',
    });
    expect(config.EMAIL_ENABLED).toBe(true);
    expect(config.EMAIL_FROM).toBe('jobs@example.com');
  });
});
