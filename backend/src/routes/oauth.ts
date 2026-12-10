import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';
import { createSession, setSessionCookies } from '../lib/session.js';
import { createOAuthState, consumeOAuthState } from '../lib/oauthState.js';
import {
  SUPPORTED_PROVIDERS,
  buildAuthorizeUrl,
  exchangeCode,
  fetchProfile,
  isProviderConfigured,
  redirectUriFor,
  type OAuthProvider,
} from '../services/oauth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { writeAuditLog } from '../utils/audit.js';
import { getSettings, type SecuritySettings } from '../services/settings.js';

const isProvider = (v: string): v is OAuthProvider =>
  (SUPPORTED_PROVIDERS as string[]).includes(v);

/** Narrow Express's loosely-typed route param to a validated provider. */
function readProvider(req: Request): OAuthProvider {
  const raw = typeof req.params.provider === 'string' ? req.params.provider : '';
  if (!isProvider(raw)) {
    throw new ApiError(400, 'Unknown provider', 'OAUTH_UNKNOWN_PROVIDER');
  }
  return raw;
}

const oauthLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

export const oauthRouter = Router();

/**
 * Frontend-facing redirect helper. Sends the browser back to the web app,
 * optionally with an error code the callback page surfaces as a toast.
 */
function redirectToFrontend(res: Response, status: 'success' | string, extra?: Record<string, string>): void {
  const url = new URL('/auth/callback', env.WEB_BASE_URL);
  url.searchParams.set('status', status);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  }
  res.redirect(url.toString());
}

/** GET /api/v1/auth/oauth/:provider — start the OAuth flow. */
oauthRouter.get('/oauth/:provider', oauthLimiter, async (req: Request, res: Response, next) => {
  try {
    const provider = readProvider(req);
    if (!isProviderConfigured(provider)) {
      redirectToFrontend(res, 'error', { code: 'oauth_not_configured', provider });
      return;
    }
    const state = await createOAuthState(provider);
    res.redirect(buildAuthorizeUrl(provider, state));
  } catch (err) {
    next(err);
  }
});

const callbackQuerySchema = z.object({
  code: z.string().min(1).max(5000),
  state: z.string().min(1).max(200),
  error: z.string().optional(),
});

/** GET /api/v1/auth/oauth/:provider/callback — provider redirect back. */
oauthRouter.get('/oauth/:provider/callback', oauthLimiter, async (req: Request, res: Response, next) => {
  let provider: OAuthProvider;
  try {
    provider = readProvider(req);
  } catch {
    redirectToFrontend(res, 'error', { code: 'oauth_error' });
    return;
  }

  try {
    // If the provider itself reported an error (user denied, etc.)
    if (typeof req.query.error === 'string') {
      redirectToFrontend(res, 'error', { code: 'oauth_error', provider, message: req.query.error });
      return;
    }

    const query = callbackQuerySchema.parse(req.query);

    // Validate the state token (single-use, matches provider).
    const validState = await consumeOAuthState(query.state, provider);
    if (!validState) {
      redirectToFrontend(res, 'error', { code: 'oauth_state_invalid', provider });
      return;
    }

    // Exchange the code → access token → profile.
    const accessToken = await exchangeCode(provider, query.code);
    const profile = await fetchProfile(provider, accessToken);

    // 1. Existing link: same provider + external id.
    let user = await prisma.user.findUnique({
      where: { oauthProvider_externalId: { oauthProvider: provider, externalId: profile.externalId } },
    });

    // 2. Email match (only when the provider verified the email): link the
    //    OAuth identity to an existing account of the same email — but only
    //    if it is a CANDIDATE, to avoid hijacking admin/editor accounts.
    if (!user && profile.emailVerified) {
      user = await prisma.user.findUnique({ where: { email: profile.email } });
      if (user && user.role !== 'CANDIDATE') {
        await writeAuditLog({
          req,
          action: 'auth.oauth_email_conflict',
          entityType: 'user',
          entityId: user.id,
          safeMetadata: { provider, email: profile.email },
        });
        redirectToFrontend(res, 'error', { code: 'oauth_email_conflict', provider });
        return;
      }
      if (user) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { oauthProvider: provider, externalId: profile.externalId },
        });
      }
    }

    if (user?.emailVerificationRequired && !user.emailVerifiedAt) {
      if (!profile.emailVerified || profile.email.toLowerCase() !== user.email.toLowerCase()) {
        redirectToFrontend(res, 'error', { code: 'oauth_email_unverified', provider });
        return;
      }
      user = await prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      });
    }

    // 3. New account.
    if (!user) {
      const security = await getSettings('security') as SecuritySettings;
      if (!security.publicRegistration) {
        redirectToFrontend(res, 'error', { code: 'registration_closed', provider });
        return;
      }
      if (security.emailVerificationRequired && !profile.emailVerified) {
        redirectToFrontend(res, 'error', { code: 'oauth_email_unverified', provider });
        return;
      }
      user = await prisma.user.create({
        data: {
          email: profile.email,
          name: profile.name,
          role: 'CANDIDATE',
          isActive: !security.accountApprovalRequired,
          emailVerificationRequired: security.emailVerificationRequired,
          emailVerifiedAt: profile.emailVerified ? new Date() : null,
          oauthProvider: provider,
          externalId: profile.externalId,
          photoUrl: profile.picture,
          candidateProfile: { create: {} },
        },
      });
      if (!user.isActive) {
        await writeAuditLog({
          req,
          actorUserId: user.id,
          action: 'auth.oauth_registration_pending_approval',
          entityType: 'user',
          entityId: user.id,
          safeMetadata: { provider },
        });
        redirectToFrontend(res, 'error', { code: 'oauth_approval_pending', provider });
        return;
      }
    } else if (!user.isActive) {
      redirectToFrontend(res, 'error', { code: 'oauth_account_disabled', provider });
      return;
    }

    // Create session + cookies (same as password login).
    const authUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      photoUrl: user.photoUrl,
    };
    const { sessionId, csrfToken, ttlSeconds } = await createSession(authUser);
    setSessionCookies(res, sessionId, csrfToken, ttlSeconds);
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await writeAuditLog({
      req,
      actorUserId: user.id,
      action: 'auth.oauth_login',
      entityType: 'user',
      entityId: user.id,
      safeMetadata: { provider, created: !user.passwordHash },
    });

    redirectToFrontend(res, 'success');
  } catch (err) {
    if (err instanceof ApiError) {
      const code =
        err.code === 'OAUTH_NOT_CONFIGURED' ? 'oauth_not_configured' :
        err.code === 'OAUTH_EXCHANGE_FAILED' ? 'oauth_exchange_failed' :
        err.code === 'OAUTH_PROFILE_FAILED' ? 'oauth_profile_failed' :
        'oauth_error';
      redirectToFrontend(res, 'error', { code, provider });
      return;
    }
    next(err);
  }
});

/** GET /api/v1/auth/oauth — list which providers are available (for the UI). */
oauthRouter.get('/oauth', (_req: Request, res: Response) => {
  res.json({
    providers: SUPPORTED_PROVIDERS.map((p) => ({
      provider: p,
      configured: isProviderConfigured(p),
      redirectUri: redirectUriFor(p),
    })),
  });
});
