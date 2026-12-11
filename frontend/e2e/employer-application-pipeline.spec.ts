import { expect, test, type Page, type Route } from '@playwright/test';

const webOrigin = `http://127.0.0.1:${Number(process.env.PLAYWRIGHT_WEB_PORT ?? 43117)}`;
const organizationId = '123e4567-e89b-12d3-a456-426614174000';
const jobId = '123e4567-e89b-12d3-a456-426614174001';
const applicationId = '123e4567-e89b-12d3-a456-426614174002';
const interviewId = '123e4567-e89b-12d3-a456-426614174003';
const candidateId = '123e4567-e89b-12d3-a456-426614174004';
const profileId = '123e4567-e89b-12d3-a456-426614174005';
const testApplicationTime = '2026-12-01T06:00:00.000Z';

type StatusHistoryEntry = {
  id: string;
  previousStatus: string | null;
  newStatus: string;
  explanation: string | null;
  createdAt: string;
  actor: { name: string | null } | null;
};

type InterviewFixture = {
  id: string;
  title: string;
  type: string;
  startsAt: string;
  timezone: string;
  location: string | null;
  meetingUrl: string | null;
  instructions: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

type EmployerApplicationNoteFixture = {
  id: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string };
};

type ApplicationFixture = {
  id: string;
  referenceNumber: string;
  applicationType: 'DIRECT';
  submissionMethod: string;
  status: string;
  submittedAt: string;
  createdAt: string;
  updatedAt: string;
  coverMessage: string | null;
  consentAcceptedAt: string;
  consentVersion: string;
  job: {
    id: string;
    slug: string;
    title: string;
    employerName: string;
    city: string;
    region: string;
  };
  profile: {
    id: string;
    headline: string;
    currentTitle: string;
    location: string;
    yearsExperience: number;
    user: { id: string; name: string; email: string };
  };
  allowedNextStatuses: string[];
  documents: Array<{ id: string; documentType: string; snapshot: unknown; createdAt: string }>;
  statusHistory: StatusHistoryEntry[];
  interviews: InterviewFixture[];
  notes: EmployerApplicationNoteFixture[];
};

type MockState = {
  application: ApplicationFixture;
  statusUpdates: Array<Record<string, unknown>>;
  noteCreates: Array<Record<string, unknown>>;
  interviewCreates: Array<Record<string, unknown>>;
  interviewUpdates: Array<Record<string, unknown>>;
  externalEmailRequests: number;
  unexpectedApiRequests: string[];
};

function createApplication(status: 'SUBMITTED' | 'INTERVIEW_SCHEDULED'): ApplicationFixture {
  const allowedNextStatuses = status === 'SUBMITTED'
    ? ['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'OFFERED', 'REJECTED']
    : ['INTERVIEW_COMPLETED', 'OFFERED', 'REJECTED'];
  return {
    id: applicationId,
    referenceNumber: 'WJ-E2E-20261201-A1B2C3D4',
    applicationType: 'DIRECT',
    submissionMethod: 'IN_APP',
    status,
    submittedAt: testApplicationTime,
    createdAt: testApplicationTime,
    updatedAt: testApplicationTime,
    coverMessage: 'Browser acceptance fixture.',
    consentAcceptedAt: testApplicationTime,
    consentVersion: '2026-01',
    job: {
      id: jobId,
      slug: 'e2e-data-analyst',
      title: 'Data Analyst',
      employerName: 'Waliin E2E Organization',
      city: 'Addis Ababa',
      region: 'Addis Ababa',
    },
    profile: {
      id: profileId,
      headline: 'Senior data analyst',
      currentTitle: 'Data Analyst',
      location: 'Addis Ababa',
      yearsExperience: 6,
      user: { id: candidateId, name: 'Mekdes Tadesse', email: 'candidate-e2e@example.test' },
    },
    allowedNextStatuses,
    documents: [{
      id: '123e4567-e89b-12d3-a456-426614174006',
      documentType: 'CV',
      snapshot: { name: 'Mekdes CV', content: { summary: 'Analytics and reporting experience.' } },
      createdAt: testApplicationTime,
    }],
    statusHistory: [{
      id: '123e4567-e89b-12d3-a456-426614174007',
      previousStatus: null,
      newStatus: 'SUBMITTED',
      explanation: 'Candidate submitted a direct application.',
      createdAt: testApplicationTime,
      actor: { name: 'Mekdes Tadesse' },
    }],
    interviews: status === 'INTERVIEW_SCHEDULED' ? [{
      id: interviewId,
      title: 'First-round interview',
      type: 'VIDEO',
      startsAt: '2026-12-20T07:00:00.000Z',
      timezone: 'Africa/Addis_Ababa',
      location: null,
      meetingUrl: 'https://meet.example.test/first-round',
      instructions: 'Please join a few minutes early.',
      status: 'SCHEDULED',
      createdAt: testApplicationTime,
      updatedAt: testApplicationTime,
    }] : [],
    notes: [],
  };
}

function applicationSummary(application: ApplicationFixture) {
  return {
    id: application.id,
    referenceNumber: application.referenceNumber,
    applicationType: application.applicationType,
    status: application.status,
    submittedAt: application.submittedAt,
    createdAt: application.createdAt,
    updatedAt: application.updatedAt,
    job: {
      id: application.job.id,
      slug: application.job.slug,
      title: application.job.title,
      city: application.job.city,
      region: application.job.region,
    },
    profile: {
      id: application.profile.id,
      headline: application.profile.headline,
      currentTitle: application.profile.currentTitle,
      user: { id: application.profile.user.id, name: application.profile.user.name },
    },
    allowedNextStatuses: application.allowedNextStatuses,
  };
}

function corsHeaders() {
  return {
    'access-control-allow-origin': webOrigin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
    'access-control-allow-headers': 'accept, content-type, x-csrf-token',
    vary: 'Origin',
  };
}

async function fulfillJson(route: Route, status: number, body: unknown) {
  await route.fulfill({ status, headers: corsHeaders(), json: body });
}

async function installEmployerApiMocks(
  page: Page,
  initialStatus: 'SUBMITTED' | 'INTERVIEW_SCHEDULED',
): Promise<MockState> {
  const state: MockState = {
    application: createApplication(initialStatus),
    statusUpdates: [],
    noteCreates: [],
    interviewCreates: [],
    interviewUpdates: [],
    externalEmailRequests: 0,
    unexpectedApiRequests: [],
  };

  await page.route('https://api.resend.com/**', async (route) => {
    state.externalEmailRequests += 1;
    await route.abort('blockedbyclient');
  });

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders() });
      return;
    }
    if (request.method() === 'GET' && path === '/api/v1/settings') {
      await fulfillJson(route, 200, { data: {
        general: {
          platformName: 'Waliin Jobs E2E', siteDescription: 'Employer acceptance fixture.',
          supportEmail: '', supportPhone: '', websiteUrl: webOrigin, socialTwitter: '',
          socialFacebook: '', socialLinkedIn: '', defaultLanguage: 'en', timezone: 'UTC', currency: 'ETB',
        },
        appearance: {
          primaryColor: '#0b4fc4', accentColor: '#ff7a00', defaultTheme: 'light',
          fontFamily: 'Arial, sans-serif', contentMaxWidth: 1152, borderRadius: 12,
          animationsEnabled: false, backToTopVisible: true, breadcrumbsVisible: true,
        },
        system: { maintenanceMode: false, maintenanceMessage: '', platformAnnouncement: '', announcementVisible: false },
        registration: { publicRegistration: true, emailVerificationRequired: true, accountApprovalRequired: false, passwordMinLength: 12 },
      } });
      return;
    }
    if (request.method() === 'GET' && path === `/api/v1/employer/organizations/${organizationId}`) {
      await fulfillJson(route, 200, { data: { id: organizationId, name: 'Waliin E2E Organization', role: 'OWNER' } });
      return;
    }
    if (request.method() === 'GET' && path === `/api/v1/employer/organizations/${organizationId}/jobs`) {
      await fulfillJson(route, 200, { data: [{ id: jobId, title: 'Data Analyst' }] });
      return;
    }
    if (request.method() === 'GET' && path === `/api/v1/employer/organizations/${organizationId}/applications`) {
      await fulfillJson(route, 200, { data: [applicationSummary(state.application)], meta: { total: 1, page: 1, pageSize: 50, totalPages: 1 } });
      return;
    }
    if (request.method() === 'GET' && path === `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}`) {
      await fulfillJson(route, 200, { data: state.application });
      return;
    }

    const noteCollectionPath = `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/notes`;
    if (request.method() === 'POST' && path === noteCollectionPath) {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.noteCreates.push(body);
      const createdAt = new Date().toISOString();
      const note: EmployerApplicationNoteFixture = {
        id: '123e4567-e89b-12d3-a456-426614174009',
        content: String(body.content),
        createdAt,
        updatedAt: createdAt,
        author: { id: '123e4567-e89b-12d3-a456-426614174010', name: 'E2E Recruiter' },
      };
      state.application.notes.unshift(note);
      await fulfillJson(route, 201, { data: note });
      return;
    }

    const statusPath = `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/status`;
    if (request.method() === 'PATCH' && path === statusPath) {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.statusUpdates.push(body);
      const previousStatus = state.application.status;
      state.application.status = String(body.status);
      state.application.allowedNextStatuses = ['ASSESSMENT', 'INTERVIEW_SCHEDULED', 'REJECTED'];
      state.application.updatedAt = new Date().toISOString();
      state.application.statusHistory.push({
        id: '123e4567-e89b-12d3-a456-426614174008',
        previousStatus,
        newStatus: state.application.status,
        explanation: typeof body.explanation === 'string' ? body.explanation : null,
        createdAt: state.application.updatedAt,
        actor: { name: 'E2E Recruiter' },
      });
      await fulfillJson(route, 200, { data: applicationSummary(state.application) });
      return;
    }

    const interviewCollectionPath = `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/interviews`;
    if (request.method() === 'POST' && path === interviewCollectionPath) {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.interviewCreates.push(body);
      const createdAt = new Date().toISOString();
      const interview: InterviewFixture = {
        id: interviewId,
        title: String(body.title),
        type: String(body.type),
        startsAt: String(body.startsAt),
        timezone: String(body.timezone),
        location: typeof body.location === 'string' ? body.location : null,
        meetingUrl: typeof body.meetingUrl === 'string' ? body.meetingUrl : null,
        instructions: typeof body.instructions === 'string' ? body.instructions : null,
        status: 'SCHEDULED',
        createdAt,
        updatedAt: createdAt,
      };
      state.application.interviews.push(interview);
      await fulfillJson(route, 201, { data: interview });
      return;
    }

    const interviewPathPrefix = `${interviewCollectionPath}/`;
    if (request.method() === 'PATCH' && path.startsWith(interviewPathPrefix)) {
      const body = request.postDataJSON() as Record<string, unknown>;
      state.interviewUpdates.push(body);
      const current = state.application.interviews.find((item) => item.id === path.slice(interviewPathPrefix.length));
      if (!current) {
        await fulfillJson(route, 404, { error: { code: 'INTERVIEW_NOT_FOUND', message: 'Interview not found.' } });
        return;
      }
      const updated: InterviewFixture = {
        ...current,
        ...body,
        title: typeof body.title === 'string' ? body.title : current.title,
        type: typeof body.type === 'string' ? body.type : current.type,
        startsAt: typeof body.startsAt === 'string' ? body.startsAt : current.startsAt,
        timezone: typeof body.timezone === 'string' ? body.timezone : current.timezone,
        location: typeof body.location === 'string' ? body.location : null,
        meetingUrl: typeof body.meetingUrl === 'string' ? body.meetingUrl : null,
        instructions: typeof body.instructions === 'string' ? body.instructions : null,
        status: typeof body.status === 'string' ? body.status : current.status,
        updatedAt: new Date().toISOString(),
      };
      state.application.interviews = state.application.interviews.map((item) => item.id === current.id ? updated : item);
      await fulfillJson(route, 200, { data: updated });
      return;
    }

    state.unexpectedApiRequests.push(`${request.method()} ${path}`);
    await fulfillJson(route, 404, { error: { code: 'NOT_FOUND', message: 'Unexpected request in employer browser acceptance test.' } });
  });

  return state;
}

test.describe('employer applicant pipeline and interview management UI', () => {
  test('adds an internal note visible to the hiring team in the application review', async ({ page }) => {
    const mock = await installEmployerApiMocks(page, 'SUBMITTED');
    const noteText = 'Discuss portfolio evidence with the panel.';

    await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
    await expect(page.getByRole('heading', { name: 'Hiring team notes' })).toBeVisible();
    await expect(page.getByText('Shared with active members of this organization only; candidates cannot see these notes.')).toBeVisible();
    await page.getByLabel('Add a note for your hiring team').fill(noteText);
    await page.getByRole('button', { name: 'Add internal note' }).click();

    await expect(page.getByText('Internal note added for your hiring team.')).toBeVisible();
    await expect(page.getByText(noteText, { exact: true })).toBeVisible();
    await expect(page.getByText('E2E Recruiter')).toBeVisible();
    expect(mock.noteCreates).toEqual([{ content: noteText }]);
    expect(mock.externalEmailRequests).toBe(0);
    expect(mock.unexpectedApiRequests).toEqual([]);
  });

  test('reviews a direct application and advances it through a permitted pipeline status', async ({ page }) => {
    const mock = await installEmployerApiMocks(page, 'SUBMITTED');
    await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Applicant pipeline' })).toBeVisible();
    await expect(page.getByText('Waliin E2E Organization · Direct applications to your organization’s vacancies.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Mekdes Tadesse/ })).toContainText('Data Analyst');
    await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();

    await expect(page.getByRole('heading', { name: 'Mekdes Tadesse' })).toBeVisible();
    await expect(page.getByText('candidate-e2e@example.test')).toBeVisible();
    await expect(page.getByText('Mekdes CV · Cv')).toBeVisible();
    await page.getByLabel('Next stage').selectOption('SHORTLISTED');
    await page.getByLabel('Optional note for the status history').fill('Advance after initial review.');
    await page.getByRole('button', { name: 'Save status' }).click();

    await expect(page.getByText('Application status updated.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Status history' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Status history' }).locator('xpath=following-sibling::ol').getByText('Shortlisted', { exact: true })).toBeVisible();
    expect(mock.statusUpdates).toEqual([{ status: 'SHORTLISTED', explanation: 'Advance after initial review.' }]);
    expect(mock.externalEmailRequests).toBe(0);
    expect(mock.unexpectedApiRequests).toEqual([]);
  });

  test('schedules an interview using the organization time zone and renders the saved interview', async ({ page }) => {
    const mock = await installEmployerApiMocks(page, 'INTERVIEW_SCHEDULED');

    await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
    await expect(page.getByRole('heading', { name: 'Schedule an interview' })).toBeVisible();
    const scheduleForm = page.getByRole('heading', { name: 'Schedule an interview' }).locator('xpath=..');
    await scheduleForm.getByLabel('Title', { exact: true }).fill('Technical interview');
    await scheduleForm.getByRole('combobox').first().selectOption('VIDEO');
    await scheduleForm.getByLabel(/Date and time/).fill('2026-12-20T10:30');
    await scheduleForm.getByLabel('Location', { exact: true }).fill('Online');
    await scheduleForm.getByLabel('Meeting URL', { exact: true }).fill('https://meet.example.test/technical');
    await scheduleForm.getByLabel('Instructions').fill('Bring one data project example.');
    await scheduleForm.getByRole('button', { name: 'Schedule interview' }).click();

    await expect(page.getByText('Interview scheduled; candidate notification recorded.')).toBeVisible();
    const interviewCard = page.locator('li').filter({ hasText: 'Technical interview' });
    await expect(interviewCard).toContainText('10:30');
    await expect(interviewCard).toContainText('Africa/Addis_Ababa');
    expect(mock.interviewCreates).toHaveLength(1);
    expect(mock.interviewCreates[0]).toMatchObject({
      title: 'Technical interview',
      type: 'VIDEO',
      startsAt: '2026-12-20T07:30:00.000Z',
      timezone: 'Africa/Addis_Ababa',
      location: 'Online',
      meetingUrl: 'https://meet.example.test/technical',
      instructions: 'Bring one data project example.',
    });
    expect(mock.externalEmailRequests).toBe(0);
    expect(mock.unexpectedApiRequests).toEqual([]);
  });

  test('reschedules an existing interview, preserves its time zone and updates its rendered status/time', async ({ page }) => {
    const mock = await installEmployerApiMocks(page, 'INTERVIEW_SCHEDULED');

    await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
    const editor = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Edit / reschedule interview' }) });
    await editor.locator('summary').click();
    await editor.getByLabel(/Date and time/).fill('2026-12-21T11:00');
    await editor.getByRole('button', { name: 'Save interview changes' }).click();

    await expect(page.getByText('Interview details updated; candidate notification recorded.')).toBeVisible();
    const interviewCard = page.locator('li').filter({ hasText: 'First-round interview' });
    await expect(interviewCard.locator('span').filter({ hasText: /^Rescheduled$/ })).toBeVisible();
    const expectedLocalTime = await page.evaluate(() => new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Africa/Addis_Ababa',
    }).format(new Date('2026-12-21T08:00:00.000Z')));
    await expect(interviewCard).toContainText(expectedLocalTime);
    expect(mock.interviewUpdates).toHaveLength(1);
    expect(mock.interviewUpdates[0]).toMatchObject({
      title: 'First-round interview',
      startsAt: '2026-12-21T08:00:00.000Z',
      timezone: 'Africa/Addis_Ababa',
      status: 'RESCHEDULED',
    });
    expect(mock.externalEmailRequests).toBe(0);
    expect(mock.unexpectedApiRequests).toEqual([]);
  });
});
