import { expect, test, type Page } from '@playwright/test';

type RuntimeSettings = {
  general: Record<string, string>;
  appearance: Record<string, string | number | boolean>;
  system: Record<string, string | boolean>;
  registration: {
    publicRegistration: boolean;
    emailVerificationRequired: boolean;
    accountApprovalRequired: boolean;
    passwordMinLength: number;
  };
};

type MockState = {
  registrationAttempts: number;
  acceptedRegistrations: number;
  passwordLengths: number[];
  verificationTokens: string[];
  resendRequests: number;
  realEmailSends: number;
};

const webOrigin = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_WEB_PORT ?? 43117)}`;
const passwordMinimum = 14;
const validPassword = 'Waliin-Acceptance-Password-42!';

function defaultSettings(): RuntimeSettings {
  return {
    general: {
      platformName: 'Waliin Jobs E2E', siteDescription: 'Browser acceptance fixture.',
      supportEmail: '', supportPhone: '', websiteUrl: webOrigin, socialTwitter: '',
      socialFacebook: '', socialLinkedIn: '', defaultLanguage: 'en', timezone: 'UTC', currency: 'ETB',
    },
    appearance: {
      primaryColor: '#0b4fc4', accentColor: '#ff7a00', defaultTheme: 'light',
      fontFamily: 'Arial, sans-serif', contentMaxWidth: 1152, borderRadius: 12,
      animationsEnabled: false, backToTopVisible: true, breadcrumbsVisible: true,
    },
    system: {
      maintenanceMode: false, maintenanceMessage: 'Maintenance fixture.',
      platformAnnouncement: '', announcementVisible: false,
    },
    registration: {
      publicRegistration: true, emailVerificationRequired: true,
      accountApprovalRequired: true, passwordMinLength: passwordMinimum,
    },
  };
}

async function installApiMocks(
  page: Page,
  registrationOverrides: Partial<RuntimeSettings['registration']> = {},
): Promise<MockState> {
  const settings = defaultSettings();
  settings.registration = { ...settings.registration, ...registrationOverrides };
  const state: MockState = {
    registrationAttempts: 0,
    acceptedRegistrations: 0,
    passwordLengths: [],
    verificationTokens: [],
    resendRequests: 0,
    realEmailSends: 0,
  };

  await page.route('https://api.resend.com/**', async (route) => {
    state.realEmailSends += 1;
    await route.abort('blockedbyclient');
  });

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const corsHeaders = {
      'access-control-allow-origin': webOrigin,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type, x-csrf-token',
      vary: 'Origin',
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    if (request.method() === 'GET' && url.pathname === '/api/v1/settings') {
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: { data: settings },
      });
      return;
    }

    if (request.method() === 'POST' && url.pathname === '/api/v1/admin/auth/candidate/register') {
      state.registrationAttempts += 1;
      const body = request.postDataJSON() as { password?: unknown };
      const passwordLength = typeof body.password === 'string' ? body.password.length : 0;
      state.passwordLengths.push(passwordLength);
      if (!settings.registration.publicRegistration) {
        await route.fulfill({
          status: 403,
          headers: corsHeaders,
          json: { error: { code: 'REGISTRATION_CLOSED', message: 'Candidate registration is currently closed.' } },
        });
        return;
      }
      if (passwordLength < settings.registration.passwordMinLength) {
        await route.fulfill({
          status: 400,
          headers: corsHeaders,
          json: {
            error: {
              code: 'VALIDATION_ERROR',
              message: `Password must be at least ${settings.registration.passwordMinLength} characters`,
            },
          },
        });
        return;
      }
      state.acceptedRegistrations += 1;
      await route.fulfill({
        status: 201,
        headers: corsHeaders,
        json: {
          user: { id: 'e2e-candidate', name: 'Acceptance Candidate', role: 'CANDIDATE' },
          awaitingApproval: true,
          requiresEmailVerification: true,
          verificationEmailSent: false,
        },
      });
      return;
    }

    if (request.method() === 'POST' && url.pathname === '/api/v1/admin/auth/candidate/verify-email') {
      const body = request.postDataJSON() as { token?: unknown };
      const token = typeof body.token === 'string' ? body.token : '';
      state.verificationTokens.push(token);
      if (token !== 'acceptance-test-token') {
        await route.fulfill({
          status: 400,
          headers: corsHeaders,
          json: { error: { code: 'VERIFICATION_INVALID', message: 'Verification link is invalid or expired.' } },
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        json: { data: { verified: true, awaitingApproval: settings.registration.accountApprovalRequired } },
      });
      return;
    }

    if (request.method() === 'POST' && url.pathname === '/api/v1/admin/auth/candidate/resend-verification') {
      state.resendRequests += 1;
      await route.fulfill({
        status: 202,
        headers: corsHeaders,
        json: { message: 'If the account needs verification, a new email will be sent.' },
      });
      return;
    }

    await route.fulfill({
      status: 404,
      headers: corsHeaders,
      json: { error: { code: 'NOT_FOUND', message: 'Unexpected API request in acceptance test.' } },
    });
  });

  return state;
}

test.describe('candidate registration and email verification', () => {
  test('uses the saved password minimum, rejects a short password, and routes a successful signup to verification', async ({ page }) => {
    const mock = await installApiMocks(page);
    const email = `candidate-${Date.now()}@example.test`;

    await page.goto('/career/register', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Create your career account' })).toBeVisible();
    await expect(page.getByText(`At least ${passwordMinimum} characters`)).toBeVisible();
    await expect(page.getByText('You will need to verify your email address.')).toBeVisible();
    await expect(page.getByText('Your account will be available after administrator approval.')).toBeVisible();

    await page.getByLabel('Full name').fill('Acceptance Candidate');
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password').fill('short-pass-12');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText(`Password must be at least ${passwordMinimum} characters`)).toBeVisible();
    expect(mock.passwordLengths).toEqual([13]);
    expect(mock.acceptedRegistrations).toBe(0);

    await page.getByLabel('Password').fill(validPassword);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/career\/verify-email\?email=/);
    await expect(page.getByRole('heading', { name: 'Email verification' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toHaveValue(email);
    expect(mock.registrationAttempts).toBe(2);
    expect(mock.acceptedRegistrations).toBe(1);
    expect(mock.passwordLengths[1]).toBe(validPassword.length);
    expect(mock.realEmailSends).toBe(0);
  });

  test('verifies a valid token and clearly reports that administrator approval is still pending', async ({ page }) => {
    const mock = await installApiMocks(page);
    const email = 'verified-candidate@example.test';

    await page.goto(`/career/verify-email?token=acceptance-test-token&email=${encodeURIComponent(email)}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Your email is verified. Your account is awaiting administrator approval before you can sign in.')).toBeVisible();
    expect(mock.verificationTokens).toEqual(['acceptance-test-token']);
    expect(mock.realEmailSends).toBe(0);
  });

  test('shows the sign-in action after verification when administrator approval is not required', async ({ page }) => {
    const mock = await installApiMocks(page, { accountApprovalRequired: false });

    await page.goto('/career/verify-email?token=acceptance-test-token', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Your email has been verified. Your account is ready.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continue to sign in' })).toHaveAttribute('href', '/career/login');
    expect(mock.verificationTokens).toEqual(['acceptance-test-token']);
    expect(mock.realEmailSends).toBe(0);
  });

  test('shows invalid-link recovery and returns the privacy-preserving resend result', async ({ page }) => {
    const mock = await installApiMocks(page);
    const email = 'expired-candidate@example.test';

    await page.goto(`/career/verify-email?token=expired-test-token&email=${encodeURIComponent(email)}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main [role="alert"]')).toContainText('Verification link is invalid or expired.');
    await expect(page.getByLabel('Email address')).toHaveValue(email);
    await page.getByRole('button', { name: 'Send a new verification link' }).click();
    await expect(page.getByRole('status')).toContainText('If the account needs verification, a new email will be sent.');
    expect(mock.verificationTokens).toEqual(['expired-test-token']);
    expect(mock.resendRequests).toBe(1);
    expect(mock.realEmailSends).toBe(0);
  });

  test('does not render the registration form when public registration is closed', async ({ page }) => {
    await installApiMocks(page, { publicRegistration: false });

    await page.goto('/career/register', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('status')).toContainText('Candidate registration is currently closed.');
    await expect(page.getByLabel('Full name')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Create account' })).toHaveCount(0);
  });
});
