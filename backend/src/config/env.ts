import 'dotenv/config';
import { z } from 'zod';

const booleanish = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'boolean' ? v : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase())));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WEB_BASE_URL: z.url().default('http://localhost:3000'),
  API_BASE_URL: z.url().default('http://localhost:4000'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  ADMIN_BOOTSTRAP_EMAIL: z.email().default('admin@example.com'),
  ADMIN_BOOTSTRAP_PASSWORD: z.string().min(8, 'ADMIN_BOOTSTRAP_PASSWORD must be at least 8 characters'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  JOB_COLLECTION_ENABLED: booleanish.default(false),
  DEFAULT_SOURCE_INTERVAL_MINUTES: z.coerce.number().int().min(5).default(360),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).default(15000),
  MAX_SOURCE_RESPONSE_BYTES: z.coerce.number().int().min(1024).default(5_000_000),
  TELEGRAM_PUBLISHING_MODE: z.enum(['disabled', 'manual_approval', 'automatic']).default('manual_approval'),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHANNEL_ID: z.string().optional(),
  TELEGRAM_PUBLISHING_ENABLED: booleanish.default(false),
  TELEGRAM_API_BASE_URL: z.url().default('https://api.telegram.org'),
});

export type Env = z.infer<typeof envSchema>;

const PLACEHOLDER_SECRET = 'replace_with_long_random_secret';
const PLACEHOLDER_BOOTSTRAP_PASSWORD = 'replace_me_before_setup';

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    if (env.SESSION_SECRET === PLACEHOLDER_SECRET) {
      throw new Error('Invalid environment configuration: SESSION_SECRET is still the placeholder value');
    }
    if (env.ADMIN_BOOTSTRAP_PASSWORD === PLACEHOLDER_BOOTSTRAP_PASSWORD) {
      throw new Error(
        'Invalid environment configuration: ADMIN_BOOTSTRAP_PASSWORD is still the placeholder value',
      );
    }
  }
  if (env.TELEGRAM_PUBLISHING_ENABLED && (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHANNEL_ID)) {
    throw new Error(
      'Invalid environment configuration: TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID are required when TELEGRAM_PUBLISHING_ENABLED=true',
    );
  }
  return env;
}

export const env = loadEnv();
