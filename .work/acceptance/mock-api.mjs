import http from 'node:http';

const port = Number(process.env.ACCEPTANCE_API_PORT ?? 4000);
const webOrigin = process.env.ACCEPTANCE_WEB_ORIGIN ?? 'http://127.0.0.1:3000';
const passwordMinLength = 14;
const counters = { registrationAttempts: 0, registrationsAccepted: 0, verificationAttempts: 0, verificationSuccesses: 0, resendRequests: 0 };

const settings = {
  general: {
    platformName: 'Waliin Jobs Acceptance Test', siteDescription: 'Local-only browser test.',
    supportEmail: '', supportPhone: '', websiteUrl: webOrigin, socialTwitter: '', socialFacebook: '',
    socialLinkedIn: '', defaultLanguage: 'en', timezone: 'Africa/Addis_Ababa', currency: 'ETB',
  },
  appearance: {
    primaryColor: '#0b4fc4', accentColor: '#ff7a00', defaultTheme: 'light',
    fontFamily: 'Arial, sans-serif', contentMaxWidth: 1152, borderRadius: 12,
    animationsEnabled: false, backToTopVisible: true, breadcrumbsVisible: true,
  },
  system: {
    maintenanceMode: false, maintenanceMessage: 'Test maintenance message.',
    platformAnnouncement: '', announcementVisible: false,
  },
  registration: {
    publicRegistration: true, emailVerificationRequired: true,
    accountApprovalRequired: true, passwordMinLength,
  },
};

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function setCors(req, res) {
  const origin = req.headers.origin;
  if (origin === webOrigin || origin === 'http://localhost:3000') {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-credentials', 'true');
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type, x-csrf-token');
    res.setHeader('vary', 'Origin');
  }
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 16_384) throw new Error('Request too large');
  }
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);

  if (req.method === 'GET' && url.pathname === '/__test__/health') {
    send(res, 200, { ok: true, counters });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/v1/settings') {
    send(res, 200, { data: settings });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/admin/auth/candidate/register') {
    counters.registrationAttempts += 1;
    let body;
    try { body = await readJson(req); } catch { send(res, 400, { error: { code: 'BAD_JSON', message: 'Request body is invalid.' } }); return; }
    const passwordLength = typeof body.password === 'string' ? body.password.length : 0;
    if (passwordLength < passwordMinLength) {
      send(res, 400, { error: { code: 'VALIDATION_ERROR', message: `Password must be at least ${passwordMinLength} characters` } });
      return;
    }
    counters.registrationsAccepted += 1;
    send(res, 201, {
      user: { id: 'acceptance-user', name: 'Acceptance Candidate', role: 'CANDIDATE' },
      awaitingApproval: true,
      requiresEmailVerification: true,
      verificationEmailSent: false,
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/admin/auth/candidate/verify-email') {
    counters.verificationAttempts += 1;
    let body;
    try { body = await readJson(req); } catch { send(res, 400, { error: { code: 'BAD_JSON', message: 'Request body is invalid.' } }); return; }
    if (body.token !== 'acceptance-test-token') {
      send(res, 400, { error: { code: 'VERIFICATION_INVALID', message: 'Verification link is invalid or expired.' } });
      return;
    }
    counters.verificationSuccesses += 1;
    send(res, 200, { data: { verified: true, awaitingApproval: true } });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/admin/auth/candidate/resend-verification') {
    counters.resendRequests += 1;
    send(res, 202, { message: 'If the account needs verification, a new email will be sent.' });
    return;
  }

  send(res, 404, { error: { code: 'NOT_FOUND', message: 'Mock endpoint not found.' } });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Acceptance mock API listening at http://127.0.0.1:${port}; no email delivery or database writes are enabled.`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
