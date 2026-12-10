import { env } from '../config/env.js';
import { ApiError } from '../middleware/errorHandler.js';

export type OAuthProvider = 'google' | 'linkedin' | 'facebook';

export const SUPPORTED_PROVIDERS: OAuthProvider[] = ['google', 'linkedin', 'facebook'];

interface ProviderConfig {
  authorizeUrl: string;
  tokenUrl: string;
  /** Userinfo URL (may include query params for providers like Facebook). */
  userinfoUrl: string;
  scope: string;
  /** How the access token is sent to the userinfo endpoint. */
  authStyle: 'bearer' | 'query';
  /** Facebook uses a different field path for the photo. */
  parsePicture: (raw: unknown) => string | undefined;
}

const PROVIDER_CONFIGS: Record<OAuthProvider, ProviderConfig> = {
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userinfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
    authStyle: 'bearer',
    parsePicture: (raw) => (raw as { picture?: string })?.picture,
  },
  linkedin: {
    authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization',
    tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
    userinfoUrl: 'https://api.linkedin.com/v2/userinfo',
    scope: 'openid profile email',
    authStyle: 'bearer',
    parsePicture: (raw) => (raw as { picture?: string })?.picture,
  },
  facebook: {
    authorizeUrl: 'https://www.facebook.com/v19.0/dialog/oauth',
    tokenUrl: 'https://graph.facebook.com/v19.0/oauth/access_token',
    userinfoUrl: 'https://graph.facebook.com/v19.0/me?fields=id,name,email,picture.type(large)',
    scope: 'email public_profile',
    authStyle: 'bearer',
    parsePicture: (raw) => {
      const data = (raw as { picture?: { data?: { url?: string } } })?.picture?.data;
      return data?.url;
    },
  },
};

interface ProviderCredentials {
  clientId: string;
  clientSecret: string;
}

function getCredentials(provider: OAuthProvider): ProviderCredentials {
  const map: Record<OAuthProvider, [id: string | undefined, secret: string | undefined]> = {
    google: [env.OAUTH_GOOGLE_CLIENT_ID, env.OAUTH_GOOGLE_CLIENT_SECRET],
    linkedin: [env.OAUTH_LINKEDIN_CLIENT_ID, env.OAUTH_LINKEDIN_CLIENT_SECRET],
    facebook: [env.OAUTH_FACEBOOK_CLIENT_ID, env.OAUTH_FACEBOOK_CLIENT_SECRET],
  };
  const [clientId, clientSecret] = map[provider];
  if (!clientId || !clientSecret) {
    throw new ApiError(503, `${provider} sign-in is not configured`, 'OAUTH_NOT_CONFIGURED');
  }
  return { clientId, clientSecret: clientSecret };
}

export function isProviderConfigured(provider: OAuthProvider): boolean {
  try {
    getCredentials(provider);
    return true;
  } catch {
    return false;
  }
}

/** The exact redirect URI that must be registered with the provider. */
export function redirectUriFor(provider: OAuthProvider): string {
  const base = env.OAUTH_REDIRECT_BASE_URL ?? env.API_BASE_URL;
  return `${base.replace(/\/$/, '')}/api/v1/auth/oauth/${provider}/callback`;
}

/** Build the provider authorize URL the browser is redirected to. */
export function buildAuthorizeUrl(provider: OAuthProvider, state: string): string {
  const { clientId } = getCredentials(provider);
  const config = PROVIDER_CONFIGS[provider];
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUriFor(provider),
    scope: config.scope,
    state,
  });
  return `${config.authorizeUrl}?${params.toString()}`;
}

export interface OAuthProfile {
  externalId: string;
  email: string;
  name: string | null;
  picture: string | null;
  emailVerified: boolean;
}

interface TokenResponse {
  access_token: string;
}

/** Exchange the authorization code for an access token. */
export async function exchangeCode(
  provider: OAuthProvider,
  code: string,
): Promise<string> {
  const { clientId, clientSecret } = getCredentials(provider);
  const config = PROVIDER_CONFIGS[provider];
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUriFor(provider),
    client_id: clientId,
    client_secret: clientSecret,
  });
  const res = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: body.toString(),
  });
  if (!res.ok) {
    throw new ApiError(502, 'Token exchange failed', 'OAUTH_EXCHANGE_FAILED');
  }
  const data = (await res.json()) as TokenResponse | { error?: string };
  if (!('access_token' in data) || !data.access_token) {
    throw new ApiError(502, 'Token exchange returned no access token', 'OAUTH_EXCHANGE_FAILED');
  }
  return data.access_token;
}

/** Fetch the user profile from the provider using the access token. */
export async function fetchProfile(
  provider: OAuthProvider,
  accessToken: string,
): Promise<OAuthProfile> {
  const config = PROVIDER_CONFIGS[provider];
  const headers: Record<string, string> = { accept: 'application/json' };
  if (config.authStyle === 'bearer') {
    headers.authorization = `Bearer ${accessToken}`;
  }
  const url =
    config.authStyle === 'query'
      ? `${config.userinfoUrl}&access_token=${encodeURIComponent(accessToken)}`
      : config.userinfoUrl;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new ApiError(502, 'Profile request failed', 'OAUTH_PROFILE_FAILED');
  }
  const raw = (await res.json()) as Record<string, unknown>;

  const externalId =
    String(raw.sub ?? raw.id ?? '').trim() ||
    (() => {
      throw new ApiError(502, 'Provider did not return a user id', 'OAUTH_PROFILE_FAILED');
    })();
  const email = String(raw.email ?? '').trim().toLowerCase();
  if (!email) {
    throw new ApiError(502, 'Provider did not return an email', 'OAUTH_PROFILE_FAILED');
  }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : null;
  const picture = config.parsePicture(raw) ?? null;
  const emailVerified =
    raw.email_verified === true ||
    raw.email_verified === 'true' ||
    raw.verified_email === true ||
    provider === 'facebook'; // Facebook verifies emails at signup

  return { externalId, email, name, picture, emailVerified };
}
