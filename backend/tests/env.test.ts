import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

const baseEnv = {
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5433/waliin_jobs_test',
  SESSION_SECRET: 'a'.repeat(48),
  ADMIN_BOOTSTRAP_PASSWORD: 'test-password-123',
};

describe('env validation', () => {
  it('accepts a minimal valid environment and applies defaults', () => {
    const env = loadEnv({ ...baseEnv });
    expect(env.NODE_ENV).toBe('development');
    expect(env.API_PORT).toBe(4000);
    expect(env.JOB_COLLECTION_ENABLED).toBe(false);
    expect(env.TELEGRAM_PUBLISHING_ENABLED).toBe(false);
    expect(env.TELEGRAM_PUBLISHING_MODE).toBe('manual_approval');
    expect(env.REQUEST_TIMEOUT_MS).toBe(15000);
  });

  it('fails fast when SESSION_SECRET is missing', () => {
    expect(() => loadEnv({ DATABASE_URL: baseEnv.DATABASE_URL })).toThrow(/SESSION_SECRET/);
  });

  it('fails fast when SESSION_SECRET is too short', () => {
    expect(() => loadEnv({ ...baseEnv, SESSION_SECRET: 'short' })).toThrow(/SESSION_SECRET/);
  });

  it('fails fast when DATABASE_URL is missing', () => {
    expect(() => loadEnv({ ...baseEnv, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it('rejects placeholder secrets in production', () => {
    expect(() =>
      loadEnv({
        ...baseEnv,
        NODE_ENV: 'production',
        SESSION_SECRET: 'replace_with_long_random_secret',
        ADMIN_BOOTSTRAP_PASSWORD: 'replace_me_before_setup',
      }),
    ).toThrow(/SESSION_SECRET/);
  });

  it('requires bot credentials when Telegram publishing is enabled', () => {
    expect(() => loadEnv({ ...baseEnv, TELEGRAM_PUBLISHING_ENABLED: 'true' })).toThrow(
      /TELEGRAM_BOT_TOKEN/,
    );
  });

  it('rejects a placeholder bot token when Telegram publishing is enabled', () => {
    expect(() =>
      loadEnv({
        ...baseEnv,
        TELEGRAM_PUBLISHING_ENABLED: 'true',
        TELEGRAM_BOT_TOKEN: 'replace_with_bot_token',
        TELEGRAM_CHANNEL_ID: '@walin_jobs',
      }),
    ).toThrow(/placeholder/);
  });

  it('isPlaceholderValue flags shipped tutorial values only', async () => {
    const { isPlaceholderValue } = await import('../src/config/env.js');
    expect(isPlaceholderValue('replace_with_bot_token')).toBe(true);
    expect(isPlaceholderValue('replace_me_before_setup')).toBe(true);
    expect(isPlaceholderValue('ChangemeNow')).toBe(true);
    expect(isPlaceholderValue('replace_with_long_random_secret')).toBe(true);
    expect(isPlaceholderValue('123456789:AAF-RealToken')).toBe(false);
    expect(isPlaceholderValue(undefined)).toBe(false);
    expect(isPlaceholderValue('')).toBe(false);
  });

  it('parses boolean-ish flags', () => {
    const env = loadEnv({ ...baseEnv, JOB_COLLECTION_ENABLED: 'yes' });
    expect(env.JOB_COLLECTION_ENABLED).toBe(true);
  });
});
