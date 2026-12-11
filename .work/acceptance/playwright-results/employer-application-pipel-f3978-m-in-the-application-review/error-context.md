# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: employer-application-pipeline.spec.ts >> employer applicant pipeline and interview management UI >> adds an internal note visible to the hiring team in the application review
- Location: e2e\employer-application-pipeline.spec.ts:348:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: expect(locator).toBeVisible() failed

Locator: getByText('Internal note added for your hiring team.')
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText('Internal note added for your hiring team.') with timeout 5000ms
  - waiting for getByText('Internal note added for your hiring team.')

```

```yaml
- link "Skip to content":
  - /url: "#main-content"
- banner:
  - link "Waliin Jobs E2E logo":
    - /url: /
    - img "Waliin Jobs E2E logo"
  - 'button "Current theme: Light mode. Click to switch."'
  - button "Open navigation menu"
  - navigation "Primary":
    - link "Browse Jobs":
      - /url: /jobs
    - link "Categories":
      - /url: /categories
    - link "Locations":
      - /url: /locations
    - link "Career profile":
      - /url: /career/register
    - link "About":
      - /url: /about
    - link "Contact":
      - /url: /contact
    - 'button "Current theme: Light mode. Click to switch."'
- navigation "Breadcrumb":
  - list:
    - listitem:
      - link "Home":
        - /url: /
    - listitem:
      - link "Employer":
        - /url: /employer
    - listitem:
      - link "Organizations":
        - /url: /employer/organizations
    - listitem:
      - link "123e4567 E89b 12d3 A456 426614174000":
        - /url: /employer/organizations/123e4567-e89b-12d3-a456-426614174000
    - listitem: Applications
- main:
  - main:
    - link "← Employer workspace":
      - /url: /employer
    - paragraph: Waliin Recruiter Pro
    - heading "Applicant pipeline" [level=1]
    - paragraph: Waliin E2E Organization · Direct applications to your organization’s vacancies.
    - text: Search applicants
    - textbox "Search applicants":
      - /placeholder: Name, vacancy, headline, or reference
    - text: Status
    - combobox "Status":
      - option "All statuses" [selected]
      - option "Submitted"
      - option "Under Review"
      - option "Shortlisted"
      - option "Assessment"
      - option "Interview Scheduled"
      - option "Interview Completed"
      - option "Offered"
      - option "Hired"
      - option "Rejected"
      - option "Withdrawn"
    - text: Vacancy
    - combobox "Vacancy":
      - option "All vacancies" [selected]
      - option "Data Analyst"
    - button "Search"
    - heading "Applications" [level=2]
    - text: 1 total
    - list:
      - listitem:
        - button "Mekdes Tadesse Data Analyst Senior data analyst · Applied Dec 1, 2026, 9:00 AM Submitted Reference WJ-E2E-20261201-A1B2C3D4" [pressed]:
          - paragraph: Mekdes Tadesse
          - paragraph: Data Analyst
          - paragraph: Senior data analyst · Applied Dec 1, 2026, 9:00 AM
          - text: Submitted
          - paragraph: Reference WJ-E2E-20261201-A1B2C3D4
    - button "Previous" [disabled]
    - text: Page 1 of 1
    - button "Next" [disabled]
    - heading "Application review" [level=2]
    - heading "Mekdes Tadesse" [level=3]
    - paragraph: Data Analyst · WJ-E2E-20261201-A1B2C3D4
    - text: Submitted
    - term: Email
    - definition: candidate-e2e@example.test
    - term: Submitted
    - definition: Dec 1, 2026, 9:00 AM
    - term: Headline
    - definition: Senior data analyst
    - term: Location / experience
    - definition: Addis Ababa · 6 years
    - heading "Cover message" [level=4]
    - paragraph: Browser acceptance fixture.
    - heading "Submitted documents" [level=4]
    - group: Mekdes CV · Cv
    - heading "Interviews" [level=4]
    - paragraph: Interview details are shared with the candidate through their application workspace.
    - paragraph: No interviews have been scheduled.
    - heading "Schedule an interview" [level=5]
    - text: Title
    - textbox "Title"
    - text: Type
    - combobox "Type":
      - option "Phone"
      - option "Video" [selected]
      - option "In Person"
      - option "Panel"
      - option "Other"
    - text: Date and time (Africa/Addis_Ababa)
    - textbox "Date and time (Africa/Addis_Ababa)"
    - text: Time zone
    - textbox "Time zone": Africa/Addis_Ababa
    - text: Location
    - textbox "Location"
    - text: Meeting URL
    - textbox "Meeting URL"
    - text: Instructions
    - textbox "Instructions"
    - button "Schedule interview"
    - heading "Hiring team notes" [level=4]
    - paragraph: Shared with active members of this organization only; candidates cannot see these notes.
    - paragraph: No internal notes yet.
    - text: Add a note for your hiring team
    - textbox "Add a note for your hiring team": Discuss portfolio evidence with the panel.
    - button "Add internal note" [disabled]:
      - status
      - text: Add internal note
    - heading "Status history" [level=4]
    - list:
      - listitem:
        - paragraph: Submitted
        - paragraph: Dec 1, 2026, 9:00 AM · Mekdes Tadesse · Candidate submitted a direct application.
    - heading "Update candidate status" [level=4]
    - text: Next stage
    - combobox "Next stage":
      - option "Choose a permitted next stage" [selected]
      - option "Under Review"
      - option "Shortlisted"
      - option "Assessment"
      - option "Interview Scheduled"
      - option "Offered"
      - option "Rejected"
    - text: Optional note for the status history
    - textbox "Optional note for the status history"
    - button "Save status" [disabled]
- contentinfo:
  - paragraph: Waliin Jobs E2E
  - paragraph: Better Jobs • Brighter Futures
  - paragraph: Employer acceptance fixture.
  - link "Visit Waliin Jobs E2E":
    - /url: http://127.0.0.1:43117/
  - paragraph: Explore
  - list:
    - listitem:
      - link "Browse jobs":
        - /url: /jobs
    - listitem:
      - link "Job categories":
        - /url: /categories
    - listitem:
      - link "Locations":
        - /url: /locations
    - listitem:
      - link "Waliin Impact":
        - /url: /impact
    - listitem:
      - link "Contact & corrections":
        - /url: /contact
  - paragraph: Information
  - list:
    - listitem:
      - link "About & how it works":
        - /url: /about
    - listitem:
      - link "Privacy":
        - /url: /privacy
    - listitem:
      - link "Terms of use":
        - /url: /terms
  - paragraph: © 2026 Waliin Jobs E2E. Listings are collected from permitted sources with attribution. Waliin Jobs is not the employer and does not accept applications on behalf of employers.
- button "Scroll to top"
- region "Notifications alt+T"
- alert
```

# Test source

```ts
  259 |         id: '123e4567-e89b-12d3-a456-426614174009',
  260 |         content: String(body.content),
  261 |         createdAt,
  262 |         updatedAt: createdAt,
  263 |         author: { id: '123e4567-e89b-12d3-a456-426614174010', name: 'E2E Recruiter' },
  264 |       };
  265 |       state.application.notes.unshift(note);
  266 |       await fulfillJson(route, 201, { data: note });
  267 |       return;
  268 |     }
  269 | 
  270 |     const statusPath = `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/status`;
  271 |     if (request.method() === 'PATCH' && path === statusPath) {
  272 |       const body = request.postDataJSON() as Record<string, unknown>;
  273 |       state.statusUpdates.push(body);
  274 |       const previousStatus = state.application.status;
  275 |       state.application.status = String(body.status);
  276 |       state.application.allowedNextStatuses = ['ASSESSMENT', 'INTERVIEW_SCHEDULED', 'REJECTED'];
  277 |       state.application.updatedAt = new Date().toISOString();
  278 |       state.application.statusHistory.push({
  279 |         id: '123e4567-e89b-12d3-a456-426614174008',
  280 |         previousStatus,
  281 |         newStatus: state.application.status,
  282 |         explanation: typeof body.explanation === 'string' ? body.explanation : null,
  283 |         createdAt: state.application.updatedAt,
  284 |         actor: { name: 'E2E Recruiter' },
  285 |       });
  286 |       await fulfillJson(route, 200, { data: applicationSummary(state.application) });
  287 |       return;
  288 |     }
  289 | 
  290 |     const interviewCollectionPath = `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/interviews`;
  291 |     if (request.method() === 'POST' && path === interviewCollectionPath) {
  292 |       const body = request.postDataJSON() as Record<string, unknown>;
  293 |       state.interviewCreates.push(body);
  294 |       const createdAt = new Date().toISOString();
  295 |       const interview: InterviewFixture = {
  296 |         id: interviewId,
  297 |         title: String(body.title),
  298 |         type: String(body.type),
  299 |         startsAt: String(body.startsAt),
  300 |         timezone: String(body.timezone),
  301 |         location: typeof body.location === 'string' ? body.location : null,
  302 |         meetingUrl: typeof body.meetingUrl === 'string' ? body.meetingUrl : null,
  303 |         instructions: typeof body.instructions === 'string' ? body.instructions : null,
  304 |         status: 'SCHEDULED',
  305 |         createdAt,
  306 |         updatedAt: createdAt,
  307 |       };
  308 |       state.application.interviews.push(interview);
  309 |       await fulfillJson(route, 201, { data: interview });
  310 |       return;
  311 |     }
  312 | 
  313 |     const interviewPathPrefix = `${interviewCollectionPath}/`;
  314 |     if (request.method() === 'PATCH' && path.startsWith(interviewPathPrefix)) {
  315 |       const body = request.postDataJSON() as Record<string, unknown>;
  316 |       state.interviewUpdates.push(body);
  317 |       const current = state.application.interviews.find((item) => item.id === path.slice(interviewPathPrefix.length));
  318 |       if (!current) {
  319 |         await fulfillJson(route, 404, { error: { code: 'INTERVIEW_NOT_FOUND', message: 'Interview not found.' } });
  320 |         return;
  321 |       }
  322 |       const updated: InterviewFixture = {
  323 |         ...current,
  324 |         ...body,
  325 |         title: typeof body.title === 'string' ? body.title : current.title,
  326 |         type: typeof body.type === 'string' ? body.type : current.type,
  327 |         startsAt: typeof body.startsAt === 'string' ? body.startsAt : current.startsAt,
  328 |         timezone: typeof body.timezone === 'string' ? body.timezone : current.timezone,
  329 |         location: typeof body.location === 'string' ? body.location : null,
  330 |         meetingUrl: typeof body.meetingUrl === 'string' ? body.meetingUrl : null,
  331 |         instructions: typeof body.instructions === 'string' ? body.instructions : null,
  332 |         status: typeof body.status === 'string' ? body.status : current.status,
  333 |         updatedAt: new Date().toISOString(),
  334 |       };
  335 |       state.application.interviews = state.application.interviews.map((item) => item.id === current.id ? updated : item);
  336 |       await fulfillJson(route, 200, { data: updated });
  337 |       return;
  338 |     }
  339 | 
  340 |     state.unexpectedApiRequests.push(`${request.method()} ${path}`);
  341 |     await fulfillJson(route, 404, { error: { code: 'NOT_FOUND', message: 'Unexpected request in employer browser acceptance test.' } });
  342 |   });
  343 | 
  344 |   return state;
  345 | }
  346 | 
  347 | test.describe('employer applicant pipeline and interview management UI', () => {
  348 |   test('adds an internal note visible to the hiring team in the application review', async ({ page }) => {
  349 |     const mock = await installEmployerApiMocks(page, 'SUBMITTED');
  350 |     const noteText = 'Discuss portfolio evidence with the panel.';
  351 | 
  352 |     await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
  353 |     await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
  354 |     await expect(page.getByRole('heading', { name: 'Hiring team notes' })).toBeVisible();
  355 |     await expect(page.getByText('Shared with active members of this organization only; candidates cannot see these notes.')).toBeVisible();
  356 |     await page.getByLabel('Add a note for your hiring team').fill(noteText);
  357 |     await page.getByRole('button', { name: 'Add internal note' }).click();
  358 | 
> 359 |     await expect(page.getByText('Internal note added for your hiring team.')).toBeVisible();
      |                                                                               ^ Error: expect(locator).toBeVisible() failed
  360 |     await expect(page.getByText(noteText, { exact: true })).toBeVisible();
  361 |     await expect(page.getByText('E2E Recruiter')).toBeVisible();
  362 |     expect(mock.noteCreates).toEqual([{ content: noteText }]);
  363 |     expect(mock.externalEmailRequests).toBe(0);
  364 |     expect(mock.unexpectedApiRequests).toEqual([]);
  365 |   });
  366 | 
  367 |   test('reviews a direct application and advances it through a permitted pipeline status', async ({ page }) => {
  368 |     const mock = await installEmployerApiMocks(page, 'SUBMITTED');
  369 |     await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
  370 |     await expect(page.getByRole('heading', { name: 'Applicant pipeline' })).toBeVisible();
  371 |     await expect(page.getByText('Waliin E2E Organization · Direct applications to your organization’s vacancies.')).toBeVisible();
  372 |     await expect(page.getByRole('button', { name: /Mekdes Tadesse/ })).toContainText('Data Analyst');
  373 |     await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
  374 | 
  375 |     await expect(page.getByRole('heading', { name: 'Mekdes Tadesse' })).toBeVisible();
  376 |     await expect(page.getByText('candidate-e2e@example.test')).toBeVisible();
  377 |     await expect(page.getByText('Mekdes CV · Cv')).toBeVisible();
  378 |     await page.getByLabel('Next stage').selectOption('SHORTLISTED');
  379 |     await page.getByLabel('Optional note for the status history').fill('Advance after initial review.');
  380 |     await page.getByRole('button', { name: 'Save status' }).click();
  381 | 
  382 |     await expect(page.getByText('Application status updated.')).toBeVisible();
  383 |     await expect(page.getByRole('heading', { name: 'Status history' })).toBeVisible();
  384 |     await expect(page.getByRole('heading', { name: 'Status history' }).locator('xpath=following-sibling::ol').getByText('Shortlisted', { exact: true })).toBeVisible();
  385 |     expect(mock.statusUpdates).toEqual([{ status: 'SHORTLISTED', explanation: 'Advance after initial review.' }]);
  386 |     expect(mock.externalEmailRequests).toBe(0);
  387 |     expect(mock.unexpectedApiRequests).toEqual([]);
  388 |   });
  389 | 
  390 |   test('schedules an interview using the organization time zone and renders the saved interview', async ({ page }) => {
  391 |     const mock = await installEmployerApiMocks(page, 'INTERVIEW_SCHEDULED');
  392 | 
  393 |     await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
  394 |     await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
  395 |     await expect(page.getByRole('heading', { name: 'Schedule an interview' })).toBeVisible();
  396 |     const scheduleForm = page.getByRole('heading', { name: 'Schedule an interview' }).locator('xpath=..');
  397 |     await scheduleForm.getByLabel('Title', { exact: true }).fill('Technical interview');
  398 |     await scheduleForm.getByRole('combobox').first().selectOption('VIDEO');
  399 |     await scheduleForm.getByLabel(/Date and time/).fill('2026-12-20T10:30');
  400 |     await scheduleForm.getByLabel('Location', { exact: true }).fill('Online');
  401 |     await scheduleForm.getByLabel('Meeting URL', { exact: true }).fill('https://meet.example.test/technical');
  402 |     await scheduleForm.getByLabel('Instructions').fill('Bring one data project example.');
  403 |     await scheduleForm.getByRole('button', { name: 'Schedule interview' }).click();
  404 | 
  405 |     await expect(page.getByText('Interview scheduled; candidate notification recorded.')).toBeVisible();
  406 |     const interviewCard = page.locator('li').filter({ hasText: 'Technical interview' });
  407 |     await expect(interviewCard).toContainText('10:30');
  408 |     await expect(interviewCard).toContainText('Africa/Addis_Ababa');
  409 |     expect(mock.interviewCreates).toHaveLength(1);
  410 |     expect(mock.interviewCreates[0]).toMatchObject({
  411 |       title: 'Technical interview',
  412 |       type: 'VIDEO',
  413 |       startsAt: '2026-12-20T07:30:00.000Z',
  414 |       timezone: 'Africa/Addis_Ababa',
  415 |       location: 'Online',
  416 |       meetingUrl: 'https://meet.example.test/technical',
  417 |       instructions: 'Bring one data project example.',
  418 |     });
  419 |     expect(mock.externalEmailRequests).toBe(0);
  420 |     expect(mock.unexpectedApiRequests).toEqual([]);
  421 |   });
  422 | 
  423 |   test('reschedules an existing interview, preserves its time zone and updates its rendered status/time', async ({ page }) => {
  424 |     const mock = await installEmployerApiMocks(page, 'INTERVIEW_SCHEDULED');
  425 | 
  426 |     await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
  427 |     await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
  428 |     const editor = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Edit / reschedule interview' }) });
  429 |     await editor.locator('summary').click();
  430 |     await editor.getByLabel(/Date and time/).fill('2026-12-21T11:00');
  431 |     await editor.getByRole('button', { name: 'Save interview changes' }).click();
  432 | 
  433 |     await expect(page.getByText('Interview details updated; candidate notification recorded.')).toBeVisible();
  434 |     const interviewCard = page.locator('li').filter({ hasText: 'First-round interview' });
  435 |     await expect(interviewCard.locator('span').filter({ hasText: /^Rescheduled$/ })).toBeVisible();
  436 |     const expectedLocalTime = await page.evaluate(() => new Intl.DateTimeFormat(undefined, {
  437 |       dateStyle: 'medium',
  438 |       timeStyle: 'short',
  439 |       timeZone: 'Africa/Addis_Ababa',
  440 |     }).format(new Date('2026-12-21T08:00:00.000Z')));
  441 |     await expect(interviewCard).toContainText(expectedLocalTime);
  442 |     expect(mock.interviewUpdates).toHaveLength(1);
  443 |     expect(mock.interviewUpdates[0]).toMatchObject({
  444 |       title: 'First-round interview',
  445 |       startsAt: '2026-12-21T08:00:00.000Z',
  446 |       timezone: 'Africa/Addis_Ababa',
  447 |       status: 'RESCHEDULED',
  448 |     });
  449 |     expect(mock.externalEmailRequests).toBe(0);
  450 |     expect(mock.unexpectedApiRequests).toEqual([]);
  451 |   });
  452 | });
  453 | 
```