import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';

/* ────────────────────────────────────────────────────────────────────────
   Centralized settings service — backed by the SystemSetting table.
   Each category is a single row keyed by a string. Values are JSON objects.
   Falls back to defaults (which may derive from env) when no DB row exists.
   ──────────────────────────────────────────────────────────────────── */

/* ── Category schemas & defaults ─────────────────────────────────────── */

export interface GeneralSettings {
  platformName:      string;
  siteDescription:    string;
  supportEmail:       string;
  supportPhone:       string;
  websiteUrl:         string;
  socialTwitter:      string;
  socialFacebook:     string;
  socialLinkedIn:     string;
  defaultLanguage:    string;
  timezone:           string;
  currency:           string;
}

export interface AppearanceSettings {
  primaryColor:        string;
  accentColor:         string;
  defaultTheme:         'light' | 'dark' | 'system';
  fontFamily:          string;
  contentMaxWidth:     number;
  borderRadius:        number;
  animationsEnabled:   boolean;
  backToTopVisible:    boolean;
  breadcrumbsVisible:  boolean;
}

export interface EmailSettings {
  senderName:                    string;
  senderEmail:                   string;
  notificationsEnabled:          boolean;
  applicationStatusNotifications: boolean;
  interviewNotifications:         boolean;
  reminderNotifications:         boolean;
}

export interface SecuritySettings {
  publicRegistration:         boolean;
  emailVerificationRequired: boolean;
  accountApprovalRequired:   boolean;
  passwordMinLength:          number;
  sessionTimeoutMinutes:      number;
  loginAttemptLimit:          number;
}

export interface JobsSettings {
  defaultApplicationMode:         'DIRECT' | 'EXTERNAL' | 'BOTH';
  defaultExpirationDays:          number;
  defaultRequiresCv:              boolean;
  defaultRequiresApplicationLetter: boolean;
  maxUploadSizeMb:                 number;
}

export interface SystemSettings {
  maintenanceMode:       boolean;
  maintenanceMessage:    string;
  platformAnnouncement:  string;
  announcementVisible:   boolean;
}

export interface PublicRegistrationSettings {
  publicRegistration: boolean;
  emailVerificationRequired: boolean;
  accountApprovalRequired: boolean;
  passwordMinLength: number;
}

export type SettingsCategory = 'general' | 'appearance' | 'email' | 'security' | 'jobs' | 'system';

export const SETTING_KEYS: SettingsCategory[] = ['general', 'appearance', 'email', 'security', 'jobs', 'system'];

export const DEFAULTS: Record<SettingsCategory, object> = {
  general: {
    platformName:   'Waliin Jobs',
    siteDescription: 'Better Jobs, Brighter Futures — Ethiopia job discovery platform.',
    supportEmail:   '',
    supportPhone:   '',
    websiteUrl:     env.WEB_BASE_URL,
    socialTwitter:  '',
    socialFacebook: '',
    socialLinkedIn: '',
    defaultLanguage: 'en',
    timezone:        'Africa/Addis_Ababa',
    currency:        'ETB',
  },
  appearance: {
    primaryColor:       '#0b4fc4',
    accentColor:        '#ff7a00',
    defaultTheme:        'system',
    fontFamily:         'Baskerville, Georgia, serif',
    contentMaxWidth:    1152,
    borderRadius:       12,
    animationsEnabled:  true,
    backToTopVisible:   true,
    breadcrumbsVisible: true,
  },
  email: {
    senderName:                    'Waliin Jobs',
    senderEmail:                   env.EMAIL_FROM ?? '',
    notificationsEnabled:          true,
    applicationStatusNotifications: true,
    interviewNotifications:         true,
    reminderNotifications:          true,
  },
  security: {
    publicRegistration:         true,
    emailVerificationRequired: false,
    accountApprovalRequired:   false,
    passwordMinLength:          12,
    sessionTimeoutMinutes:      720,
    loginAttemptLimit:          10,
  },
  jobs: {
    defaultApplicationMode:           'EXTERNAL',
    defaultExpirationDays:            30,
    defaultRequiresCv:                false,
    defaultRequiresApplicationLetter: false,
    maxUploadSizeMb:                   5,
  },
  system: {
    maintenanceMode:      false,
    maintenanceMessage:   'We are performing scheduled maintenance. Please check back shortly.',
    platformAnnouncement: '',
    announcementVisible:  false,
  },
};

/* ── Read / write ────────────────────────────────────────────────────── */

export async function getSettings(category: SettingsCategory): Promise<object> {
  const row = await prisma.systemSetting.findUnique({ where: { key: category } });
  return (row?.value ?? DEFAULTS[category]) as object;
}

export async function getAllSettings(): Promise<Record<SettingsCategory, object>> {
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: SETTING_KEYS } } });
  const result = {} as Record<SettingsCategory, object>;
  for (const key of SETTING_KEYS) {
    const row = rows.find((r) => r.key === key);
    result[key] = (row?.value ?? DEFAULTS[key]) as object;
  }
  return result;
}

export async function upsertSettings(
  category: SettingsCategory,
  value: object,
  actorUserId: string,
): Promise<object> {
  // Merge with existing so partial updates are supported.
  const existing = await getSettings(category);
  const merged = { ...existing, ...value };

  await prisma.systemSetting.upsert({
    where: { key: category },
    create: { key: category, value: merged, updatedByUserId: actorUserId },
    update: { value: merged, updatedByUserId: actorUserId },
  });

  return merged;
}

export async function resetSettings(category: SettingsCategory, _actorUserId: string): Promise<object> {
  await prisma.systemSetting.delete({ where: { key: category } }).catch(() => undefined);
  return DEFAULTS[category];
}

/** Backward-compatible no-op; settings are read-through to PostgreSQL now. */
export function clearSettingsCache(): void {
}

/** Public-safe settings — no credentials, email addresses, or administrative controls. */
export async function getPublicSettings(): Promise<{
  appearance: AppearanceSettings;
  general: GeneralSettings;
  system: SystemSettings;
  registration: PublicRegistrationSettings;
}> {
  const [appearance, general, system, security] = await Promise.all([
    getSettings('appearance'),
    getSettings('general'),
    getSettings('system'),
    getSettings('security'),
  ]);
  return {
    appearance: appearance as AppearanceSettings,
    general: general as GeneralSettings,
    system: system as SystemSettings,
    registration: {
      publicRegistration: (security as SecuritySettings).publicRegistration,
      emailVerificationRequired: (security as SecuritySettings).emailVerificationRequired,
      accountApprovalRequired: (security as SecuritySettings).accountApprovalRequired,
      passwordMinLength: (security as SecuritySettings).passwordMinLength,
    },
  };
}

/* ── Env-derived status (read-only, for display) ─────────────────────── */

export function getEnvStatus() {
  return {
    ai: {
      enabled: env.AI_ENABLED,
      provider: env.AI_PROVIDER,
      model: env.AI_PRIMARY_MODEL,
      dailyLimit: env.AI_DAILY_REQUEST_LIMIT,
      fallbackEnabled: env.AI_FALLBACK_ENABLED,
      fallbackProvider: env.AI_FALLBACK_PROVIDER,
      geminiKeyConfigured: Boolean(env.GEMINI_API_KEY),
      groqKeyConfigured: Boolean(env.GROQ_API_KEY),
    },
    email: {
      enabled: env.EMAIL_ENABLED,
      resendKeyConfigured: Boolean(env.RESEND_API_KEY),
      emailFromConfigured: Boolean(env.EMAIL_FROM),
    },
    telegram: {
      enabled: env.TELEGRAM_PUBLISHING_ENABLED,
      mode: env.TELEGRAM_PUBLISHING_MODE,
      tokenConfigured: Boolean(env.TELEGRAM_BOT_TOKEN),
    },
    oauth: {
      google: Boolean(env.OAUTH_GOOGLE_CLIENT_ID && env.OAUTH_GOOGLE_CLIENT_SECRET),
      linkedin: Boolean(env.OAUTH_LINKEDIN_CLIENT_ID && env.OAUTH_LINKEDIN_CLIENT_SECRET),
      facebook: Boolean(env.OAUTH_FACEBOOK_CLIENT_ID && env.OAUTH_FACEBOOK_CLIENT_SECRET),
    },
    jobCollection: {
      enabled: env.JOB_COLLECTION_ENABLED,
    },
  };
}
