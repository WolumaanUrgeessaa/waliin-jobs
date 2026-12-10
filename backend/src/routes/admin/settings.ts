import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middleware/auth.js';
import {
  SETTING_KEYS,
  DEFAULTS,
  getAllSettings,
  upsertSettings,
  resetSettings,
  getEnvStatus,
  getSettings,
  type EmailSettings,
  type SettingsCategory,
} from '../../services/settings.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminSettingsRouter = Router();

/* ── Validation schemas per category ─────────────────────────────────── */

const generalSchema = z.object({
  platformName: z.string().trim().min(1).max(100).optional(),
  siteDescription: z.string().max(500).optional(),
  supportEmail: z.string().email().max(200).optional(),
  supportPhone: z.string().max(50).optional(),
  websiteUrl: z.string().max(300).optional(),
  socialTwitter: z.string().max(200).optional(),
  socialFacebook: z.string().max(200).optional(),
  socialLinkedIn: z.string().max(200).optional(),
  defaultLanguage: z.string().max(10).optional(),
  timezone: z.string().max(100).optional(),
  currency: z.string().max(10).optional(),
});

const appearanceSchema = z.object({
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  defaultTheme: z.enum(['light', 'dark', 'system']).optional(),
  fontFamily: z.string().max(300).optional(),
  contentMaxWidth: z.number().int().min(640).max(1920).optional(),
  borderRadius: z.number().int().min(0).max(32).optional(),
  animationsEnabled: z.boolean().optional(),
  backToTopVisible: z.boolean().optional(),
  breadcrumbsVisible: z.boolean().optional(),
});

const emailSchema = z.object({
  senderName: z.string().trim().min(1).max(100).optional(),
  senderEmail: z.union([z.literal(''), z.string().email().max(200)]).optional(),
  notificationsEnabled: z.boolean().optional(),
  applicationStatusNotifications: z.boolean().optional(),
  interviewNotifications: z.boolean().optional(),
  reminderNotifications: z.boolean().optional(),
});

const securitySchema = z.object({
  publicRegistration: z.boolean().optional(),
  emailVerificationRequired: z.boolean().optional(),
  accountApprovalRequired: z.boolean().optional(),
  passwordMinLength: z.number().int().min(8).max(128).optional(),
  sessionTimeoutMinutes: z.number().int().min(5).max(10080).optional(),
  loginAttemptLimit: z.number().int().min(1).max(100).optional(),
});

const jobsSchema = z.object({
  defaultApplicationMode: z.enum(['DIRECT', 'EXTERNAL', 'BOTH']).optional(),
  defaultExpirationDays: z.number().int().min(1).max(365).optional(),
  defaultRequiresCv: z.boolean().optional(),
  defaultRequiresApplicationLetter: z.boolean().optional(),
  maxUploadSizeMb: z.number().int().min(1).max(50).optional(),
});

const systemSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().max(500).optional(),
  platformAnnouncement: z.string().max(500).optional(),
  announcementVisible: z.boolean().optional(),
});

const schemas: Record<SettingsCategory, z.ZodType<object>> = {
  general: generalSchema as z.ZodType<object>,
  appearance: appearanceSchema as z.ZodType<object>,
  email: emailSchema as z.ZodType<object>,
  security: securitySchema as z.ZodType<object>,
  jobs: jobsSchema as z.ZodType<object>,
  system: systemSchema as z.ZodType<object>,
};

/* ── Routes ──────────────────────────────────────────────────────────── */

/** GET /api/v1/admin/settings — all settings + env status (secrets masked). */
adminSettingsRouter.get('/', async (_req, res, next) => {
  try {
    const [settings, envStatus] = await Promise.all([
      getAllSettings(),
      getEnvStatus(),
    ]);
    res.json({ data: { settings, env: envStatus, defaults: DEFAULTS } });
  } catch (error) {
    next(error);
  }
});

/** GET /api/v1/admin/settings/:category — single category. */
adminSettingsRouter.get('/:category', async (req, res, next) => {
  try {
    const category = req.params.category as SettingsCategory;
    if (!SETTING_KEYS.includes(category)) {
      throw new ApiError(400, 'Unknown settings category', 'UNKNOWN_CATEGORY');
    }
    const { getSettings } = await import('../../services/settings.js');
    const value = await getSettings(category);
    res.json({ data: value, defaults: DEFAULTS[category] });
  } catch (error) {
    next(error);
  }
});

/** PATCH /api/v1/admin/settings/:category — upsert a category (partial merge). ADMIN only. */
adminSettingsRouter.patch('/:category', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const category = req.params.category as SettingsCategory;
    if (!SETTING_KEYS.includes(category)) {
      throw new ApiError(400, 'Unknown settings category', 'UNKNOWN_CATEGORY');
    }
    const parsed = schemas[category].parse(req.body);
    const updated = await upsertSettings(category, parsed, req.user!.id);

    await writeAuditLog({
      req,
      actorUserId: req.user!.id,
      action: 'settings.updated',
      entityType: 'system_setting',
      entityId: category,
      safeMetadata: { category, fields: Object.keys(parsed) },
    });

    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

/** POST /api/v1/admin/settings/:category/reset — restore defaults. ADMIN only. */
adminSettingsRouter.post('/:category/reset', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const category = req.params.category as SettingsCategory;
    if (!SETTING_KEYS.includes(category)) {
      throw new ApiError(400, 'Unknown settings category', 'UNKNOWN_CATEGORY');
    }
    const reset = await resetSettings(category, req.user!.id);

    await writeAuditLog({
      req,
      actorUserId: req.user!.id,
      action: 'settings.reset',
      entityType: 'system_setting',
      entityId: category,
      safeMetadata: { category },
    });

    res.json({ data: reset });
  } catch (error) {
    next(error);
  }
});

/** POST /api/v1/admin/settings/test-email — send a test email. ADMIN only. */
adminSettingsRouter.post('/test-email', requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { formatEmailFrom, sendResendEmail, ResendEmailError } = await import('../../services/resendEmail.js');
    const to = z.string().email().parse(req.body.to);
    const emailSettings = await getSettings('email') as EmailSettings;
    try {
      await sendResendEmail({
        to,
        subject: 'Waliin Jobs — test email',
        text: 'This is a test email from Waliin Jobs. If you received this, your email configuration is working correctly.',
        idempotencyKey: `test-email-${Date.now()}`,
        from: formatEmailFrom(emailSettings.senderName, emailSettings.senderEmail),
      });
      res.json({ data: { sent: true } });
    } catch (error) {
      if (error instanceof ResendEmailError) {
        throw new ApiError(502, `Email delivery failed (HTTP ${error.statusCode})`, 'EMAIL_SEND_FAILED');
      }
      throw error;
    }
  } catch (error) {
    next(error);
  }
});
