# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: employer-application-pipeline.spec.ts >> employer applicant pipeline and interview management UI >> schedules an interview using the organization time zone and renders the saved interview
- Location: e2e\employer-application-pipeline.spec.ts:343:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
Call log:
  - navigating to "http://127.0.0.1:43118/employer/organizations/123e4567-e89b-12d3-a456-426614174000/applications", waiting until "domcontentloaded"

```

# Test source

```ts
  246 |       state.application.status = String(body.status);
  247 |       state.application.allowedNextStatuses = ['ASSESSMENT', 'INTERVIEW_SCHEDULED', 'REJECTED'];
  248 |       state.application.updatedAt = new Date().toISOString();
  249 |       state.application.statusHistory.push({
  250 |         id: '123e4567-e89b-12d3-a456-426614174008',
  251 |         previousStatus,
  252 |         newStatus: state.application.status,
  253 |         explanation: typeof body.explanation === 'string' ? body.explanation : null,
  254 |         createdAt: state.application.updatedAt,
  255 |         actor: { name: 'E2E Recruiter' },
  256 |       });
  257 |       await fulfillJson(route, 200, { data: applicationSummary(state.application) });
  258 |       return;
  259 |     }
  260 | 
  261 |     const interviewCollectionPath = `/api/v1/employer/organizations/${organizationId}/applications/${applicationId}/interviews`;
  262 |     if (request.method() === 'POST' && path === interviewCollectionPath) {
  263 |       const body = request.postDataJSON() as Record<string, unknown>;
  264 |       state.interviewCreates.push(body);
  265 |       const createdAt = new Date().toISOString();
  266 |       const interview: InterviewFixture = {
  267 |         id: interviewId,
  268 |         title: String(body.title),
  269 |         type: String(body.type),
  270 |         startsAt: String(body.startsAt),
  271 |         timezone: String(body.timezone),
  272 |         location: typeof body.location === 'string' ? body.location : null,
  273 |         meetingUrl: typeof body.meetingUrl === 'string' ? body.meetingUrl : null,
  274 |         instructions: typeof body.instructions === 'string' ? body.instructions : null,
  275 |         status: 'SCHEDULED',
  276 |         createdAt,
  277 |         updatedAt: createdAt,
  278 |       };
  279 |       state.application.interviews.push(interview);
  280 |       await fulfillJson(route, 201, { data: interview });
  281 |       return;
  282 |     }
  283 | 
  284 |     const interviewPathPrefix = `${interviewCollectionPath}/`;
  285 |     if (request.method() === 'PATCH' && path.startsWith(interviewPathPrefix)) {
  286 |       const body = request.postDataJSON() as Record<string, unknown>;
  287 |       state.interviewUpdates.push(body);
  288 |       const current = state.application.interviews.find((item) => item.id === path.slice(interviewPathPrefix.length));
  289 |       if (!current) {
  290 |         await fulfillJson(route, 404, { error: { code: 'INTERVIEW_NOT_FOUND', message: 'Interview not found.' } });
  291 |         return;
  292 |       }
  293 |       const updated: InterviewFixture = {
  294 |         ...current,
  295 |         ...body,
  296 |         title: typeof body.title === 'string' ? body.title : current.title,
  297 |         type: typeof body.type === 'string' ? body.type : current.type,
  298 |         startsAt: typeof body.startsAt === 'string' ? body.startsAt : current.startsAt,
  299 |         timezone: typeof body.timezone === 'string' ? body.timezone : current.timezone,
  300 |         location: typeof body.location === 'string' ? body.location : null,
  301 |         meetingUrl: typeof body.meetingUrl === 'string' ? body.meetingUrl : null,
  302 |         instructions: typeof body.instructions === 'string' ? body.instructions : null,
  303 |         status: typeof body.status === 'string' ? body.status : current.status,
  304 |         updatedAt: new Date().toISOString(),
  305 |       };
  306 |       state.application.interviews = state.application.interviews.map((item) => item.id === current.id ? updated : item);
  307 |       await fulfillJson(route, 200, { data: updated });
  308 |       return;
  309 |     }
  310 | 
  311 |     state.unexpectedApiRequests.push(`${request.method()} ${path}`);
  312 |     await fulfillJson(route, 404, { error: { code: 'NOT_FOUND', message: 'Unexpected request in employer browser acceptance test.' } });
  313 |   });
  314 | 
  315 |   return state;
  316 | }
  317 | 
  318 | test.describe('employer applicant pipeline and interview management UI', () => {
  319 |   test('reviews a direct application and advances it through a permitted pipeline status', async ({ page }) => {
  320 |     const mock = await installEmployerApiMocks(page, 'SUBMITTED');
  321 | 
  322 |     await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
  323 |     await expect(page.getByRole('heading', { name: 'Applicant pipeline' })).toBeVisible();
  324 |     await expect(page.getByText('Waliin E2E Organization · Direct applications to your organization’s vacancies.')).toBeVisible();
  325 |     await expect(page.getByRole('button', { name: /Mekdes Tadesse/ })).toContainText('Data Analyst');
  326 |     await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
  327 | 
  328 |     await expect(page.getByRole('heading', { name: 'Mekdes Tadesse' })).toBeVisible();
  329 |     await expect(page.getByText('candidate-e2e@example.test')).toBeVisible();
  330 |     await expect(page.getByText('Mekdes CV · Cv')).toBeVisible();
  331 |     await page.getByLabel('Next stage').selectOption('SHORTLISTED');
  332 |     await page.getByLabel('Optional note for the status history').fill('Advance after initial review.');
  333 |     await page.getByRole('button', { name: 'Save status' }).click();
  334 | 
  335 |     await expect(page.getByRole('status')).toContainText('Application status updated.');
  336 |     await expect(page.getByRole('heading', { name: 'Status history' })).toBeVisible();
  337 |     await expect(page.getByText('Shortlisted').first()).toBeVisible();
  338 |     expect(mock.statusUpdates).toEqual([{ status: 'SHORTLISTED', explanation: 'Advance after initial review.' }]);
  339 |     expect(mock.externalEmailRequests).toBe(0);
  340 |     expect(mock.unexpectedApiRequests).toEqual([]);
  341 |   });
  342 | 
  343 |   test('schedules an interview using the organization time zone and renders the saved interview', async ({ page }) => {
  344 |     const mock = await installEmployerApiMocks(page, 'INTERVIEW_SCHEDULED');
  345 | 
> 346 |     await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
      |                ^ Error: page.goto: net::ERR_ABORTED; maybe frame was detached?
  347 |     await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
  348 |     await expect(page.getByRole('heading', { name: 'Schedule an interview' })).toBeVisible();
  349 |     await page.getByLabel('Title', { exact: true }).fill('Technical interview');
  350 |     await page.getByLabel('Type', { exact: true }).selectOption('VIDEO');
  351 |     await page.getByLabel(/Date and time/).fill('2026-12-20T10:30');
  352 |     await page.getByLabel('Location', { exact: true }).fill('Online');
  353 |     await page.getByLabel('Meeting URL', { exact: true }).fill('https://meet.example.test/technical');
  354 |     await page.getByLabel('Instructions').fill('Bring one data project example.');
  355 |     await page.getByRole('button', { name: 'Schedule interview' }).click();
  356 | 
  357 |     await expect(page.getByRole('status')).toContainText('Interview scheduled; candidate notification recorded.');
  358 |     const interviewCard = page.locator('li').filter({ hasText: 'Technical interview' });
  359 |     await expect(interviewCard).toContainText('10:30');
  360 |     await expect(interviewCard).toContainText('Africa/Addis_Ababa');
  361 |     expect(mock.interviewCreates).toHaveLength(1);
  362 |     expect(mock.interviewCreates[0]).toMatchObject({
  363 |       title: 'Technical interview',
  364 |       type: 'VIDEO',
  365 |       startsAt: '2026-12-20T07:30:00.000Z',
  366 |       timezone: 'Africa/Addis_Ababa',
  367 |       location: 'Online',
  368 |       meetingUrl: 'https://meet.example.test/technical',
  369 |       instructions: 'Bring one data project example.',
  370 |     });
  371 |     expect(mock.externalEmailRequests).toBe(0);
  372 |     expect(mock.unexpectedApiRequests).toEqual([]);
  373 |   });
  374 | 
  375 |   test('reschedules an existing interview, preserves its time zone and updates its rendered status/time', async ({ page }) => {
  376 |     const mock = await installEmployerApiMocks(page, 'INTERVIEW_SCHEDULED');
  377 | 
  378 |     await page.goto(`/employer/organizations/${organizationId}/applications`, { waitUntil: 'domcontentloaded' });
  379 |     await page.getByRole('button', { name: /Mekdes Tadesse/ }).click();
  380 |     const editor = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Edit / reschedule interview' }) });
  381 |     await editor.locator('summary').click();
  382 |     await editor.getByLabel(/Date and time/).fill('2026-12-21T11:00');
  383 |     await editor.getByRole('button', { name: 'Save interview changes' }).click();
  384 | 
  385 |     await expect(page.getByRole('status')).toContainText('Interview details updated; candidate notification recorded.');
  386 |     const interviewCard = page.locator('li').filter({ hasText: 'First-round interview' });
  387 |     await expect(interviewCard.getByText('Rescheduled')).toBeVisible();
  388 |     const expectedLocalTime = await page.evaluate(() => new Intl.DateTimeFormat(undefined, {
  389 |       dateStyle: 'medium',
  390 |       timeStyle: 'short',
  391 |       timeZone: 'Africa/Addis_Ababa',
  392 |     }).format(new Date('2026-12-21T08:00:00.000Z')));
  393 |     await expect(interviewCard).toContainText(expectedLocalTime);
  394 |     expect(mock.interviewUpdates).toHaveLength(1);
  395 |     expect(mock.interviewUpdates[0]).toMatchObject({
  396 |       title: 'First-round interview',
  397 |       startsAt: '2026-12-21T08:00:00.000Z',
  398 |       timezone: 'Africa/Addis_Ababa',
  399 |       status: 'RESCHEDULED',
  400 |     });
  401 |     expect(mock.externalEmailRequests).toBe(0);
  402 |     expect(mock.unexpectedApiRequests).toEqual([]);
  403 |   });
  404 | });
  405 | 
```