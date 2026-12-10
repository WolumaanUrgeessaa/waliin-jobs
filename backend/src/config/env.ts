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
  AI_ENABLED: booleanish.default(false),
  AI_PROVIDER: z.enum(['gemini', 'groq', 'disabled']).default('gemini'),
  AI_PRIMARY_MODEL: z.string().min(1).max(100).default('gemini-3.5-flash-lite'),
  AI_PRIMARY_FREE_CONFIRMED: booleanish.default(false),
  AI_FALLBACK_PROVIDER: z.enum(['groq', 'gemini', 'disabled']).default('disabled'),
  AI_FALLBACK_MODEL: z.string().min(1).max(100).default(''),
  AI_FALLBACK_FREE_CONFIRMED: booleanish.default(false),
  AI_FALLBACK_ENABLED: booleanish.default(false),
  AI_EXTERNAL_PROCESSING_CONSENT_REQUIRED: booleanish.default(true),
  GEMINI_API_KEY: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).default(15000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(3).default(1),
  AI_DAILY_REQUEST_LIMIT: z.coerce.number().int().min(1).max(1000).default(20),
  TELEGRAM_PUBLISHING_MODE: z.enum(['disabled', 'manual_approval', 'automatic']).default('manual_approval'),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHANNEL_ID: z.string().optional(),
  TELEGRAM_PUBLISHING_ENABLED: booleanish.default(false),
  TELEGRAM_API_BASE_URL: z.url().default('https://api.telegram.org'),
  EMAIL_ENABLED: booleanish.default(false),
  RESEND_API_KEY: z.string().trim().optional(),
  EMAIL_FROM: z.union([z.email(), z.literal('')]).optional().transform((value) => value || undefined),

  // --- OAuth social login (candidates only; per-provider, all optional) ---
  OAUTH_GOOGLE_CLIENT_ID: z.string().optional(),
  OAUTH_GOOGLE_CLIENT_SECRET: z.string().optional(),
  OAUTH_LINKEDIN_CLIENT_ID: z.string().optional(),
  OAUTH_LINKEDIN_CLIENT_SECRET: z.string().optional(),
  OAUTH_FACEBOOK_CLIENT_ID: z.string().optional(),
  OAUTH_FACEBOOK_CLIENT_SECRET: z.string().optional(),
  OAUTH_REDIRECT_BASE_URL: z.url().optional(),
});

export type Env = z.infer<typeof envSchema>;

const PLACEHOLDER_SECRET = 'replace_with_long_random_secret';
const PLACEHOLDER_BOOTSTRAP_PASSWORD = 'replace_me_before_setup';

/**
 * True for known shipped tutorial values (see .env.example) that must be
 * replaced with a real secret before use. Matches the leading segment so all
 * `replace_with_*` / `replace_me_*` / `changeme*` variants are caught.
 */
export function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return false;
  const v = value.trim().toLowerCase();
  return v.startsWith('replace_with') || v.startsWith('replace_me') || v.startsWith('changeme');
}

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
  if (env.TELEGRAM_PUBLISHING_ENABLED && isPlaceholderValue(env.TELEGRAM_BOT_TOKEN)) {
    throw new Error(
      'Invalid environment configuration: TELEGRAM_BOT_TOKEN is still the placeholder value — create a bot with @BotFather and set a real token',
    );
  }
  if (env.EMAIL_ENABLED && (!env.RESEND_API_KEY || !env.EMAIL_FROM)) {
    throw new Error('Invalid environment configuration: RESEND_API_KEY and EMAIL_FROM are required when EMAIL_ENABLED=true');
  }
  if (env.EMAIL_ENABLED && isPlaceholderValue(env.RESEND_API_KEY)) {
    throw new Error('Invalid environment configuration: RESEND_API_KEY is still a placeholder value');
  }
  if (env.AI_ENABLED && env.AI_PROVIDER !== 'disabled') {
    const hasPrimaryKey = env.AI_PROVIDER === 'gemini' ? !!env.GEMINI_API_KEY : !!env.GROQ_API_KEY;
    if (!hasPrimaryKey) {
      throw new Error(
        `Invalid environment configuration: ${env.AI_PROVIDER.toUpperCase()}_API_KEY is required when AI_ENABLED=true`,
      );
    }
    if (!env.AI_PRIMARY_FREE_CONFIRMED) {
      throw new Error('Invalid environment configuration: AI_PRIMARY_FREE_CONFIRMED must be true before AI_ENABLED=true');
    }
  }
  if (env.AI_FALLBACK_ENABLED && env.AI_FALLBACK_PROVIDER !== 'disabled') {
    const fallbackKey = env.AI_FALLBACK_PROVIDER === 'gemini' ? env.GEMINI_API_KEY : env.GROQ_API_KEY;
    if (!fallbackKey) {
      throw new Error(
        `Invalid environment configuration: ${env.AI_FALLBACK_PROVIDER.toUpperCase()}_API_KEY is required when AI_FALLBACK_ENABLED=true`,
      );
    }
    if (!env.AI_FALLBACK_MODEL || !env.AI_FALLBACK_FREE_CONFIRMED) {
      throw new Error('Invalid environment configuration: configure AI_FALLBACK_MODEL and confirm its free-tier eligibility before enabling fallback');
    }
  }

  // OAuth: a provider must have both client ID and secret (or neither).
  const oauthPairs: Array<[label: string, id: string | undefined, secret: string | undefined]> = [
    ['GOOGLE', env.OAUTH_GOOGLE_CLIENT_ID, env.OAUTH_GOOGLE_CLIENT_SECRET],
    ['LINKEDIN', env.OAUTH_LINKEDIN_CLIENT_ID, env.OAUTH_LINKEDIN_CLIENT_SECRET],
    ['FACEBOOK', env.OAUTH_FACEBOOK_CLIENT_ID, env.OAUTH_FACEBOOK_CLIENT_SECRET],
  ];
  for (const [label, id, secret] of oauthPairs) {
    const hasId = Boolean(id);
    const hasSecret = Boolean(secret);
    if (hasId !== hasSecret) {
      throw new Error(
        `Invalid environment configuration: OAUTH_${label}_CLIENT_ID and OAUTH_${label}_CLIENT_SECRET must both be set (or both left empty)`,
      );
    }
  }
  return env;
}

export const env = loadEnv();
