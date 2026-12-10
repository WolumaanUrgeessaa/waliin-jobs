import request from 'supertest';
import { describe, expect, it, beforeAll, afterAll, vi } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';
import { env } from '../src/config/env.js';

let agent: ReturnType<typeof request.agent>;
let csrfToken = '';
let profileUserId = '';
let candidateEmail = '';
let sourceId = '';
let jobId = '';
let qualificationGapJobId = '';
let cvId = '';
let letterId = '';
let linkedApplicationId = '';
let secondAgent: ReturnType<typeof request.agent>;
let secondUserId = '';
let analyticsActorId = '';

beforeAll(async () => {
  agent = request.agent(app);
  candidateEmail = `career-test-${Date.now()}@test.local`;
  const login = await agent.post('/api/v1/admin/auth/candidate/register').send({
    email: candidateEmail,
    name: 'Career Test Candidate',
    password: 'candidate-test-password-2026',
  });

  if (login.status !== 201) {
    throw new Error(`Unable to register test candidate: ${login.status} ${login.body?.error?.message ?? ''}`);
  }

  const cookies = login.headers['set-cookie'];
  const cookieList = Array.isArray(cookies) ? cookies : typeof cookies === 'string' ? [cookies] : [];
  csrfToken = cookieList
    .find((cookie: string) => cookie.startsWith('wj_csrf='))
    ?.split(';')[0]
    ?.split('=')[1] ?? '';

  if (!csrfToken) {
    throw new Error('CSRF cookie was not set after login');
  }

  const user = await prisma.user.findUnique({ where: { email: candidateEmail } });
  if (!user) {
    throw new Error('Admin user was not found for profile test');
  }
  profileUserId = user.id;

  const source = await prisma.jobSource.create({
    data: {
      name: `career-test-source-${Date.now()}`,
      baseUrl: 'https://career-test.example/jobs',
      sourceType: 'MANUAL',
      permissionStatus: 'PERMITTED',
      enabled: false,
    },
  });
  sourceId = source.id;
  const job = await prisma.job.create({
    data: {
      sourceId,
      canonicalUrl: 'https://career-test.example/jobs/backend-engineer',
      slug: `career-test-job-${Date.now()}`,
      title: 'Backend Engineer',
      employerName: 'Career Test Employer',
      descriptionText: 'Build TypeScript services and maintain PostgreSQL APIs. English communication is useful. A Bachelor\'s degree in Computer Science is required.',
      employmentType: 'FULL_TIME',
      experienceLevel: 'SENIOR',
      status: 'ACTIVE',
      reviewStatus: 'APPROVED',
      contentHash: 'career-test-content-hash',
      isDemo: false,
    },
  });
  jobId = job.id;
});

afterAll(async () => {
  if (profileUserId) await prisma.user.deleteMany({ where: { id: profileUserId } });
  if (secondUserId) await prisma.user.deleteMany({ where: { id: secondUserId } });
  if (analyticsActorId) await prisma.user.deleteMany({ where: { id: analyticsActorId } });
  if (jobId) await prisma.job.deleteMany({ where: { id: jobId } });
  if (qualificationGapJobId) await prisma.job.deleteMany({ where: { id: qualificationGapJobId } });
  if (sourceId) await prisma.jobSource.deleteMany({ where: { id: sourceId } });
});

describe('candidate profile management', () => {
  it('creates a profile and calculates completeness', async () => {
    const res = await agent
      .post('/api/v1/profile')
      .set('x-csrf-token', csrfToken)
      .send({
        name: 'Updated Career Candidate',
        headline: 'Senior product engineer',
        summary: 'Builds reliable backend systems and solves cross-team problems.',
        currentTitle: 'Senior Backend Engineer',
        location: 'Addis Ababa',
        preferredLocations: ['Addis Ababa', 'Remote'],
        yearsExperience: 7,
        availability: 'Available immediately',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.headline).toBe('Senior product engineer');
    expect(res.body.data.user.name).toBe('Updated Career Candidate');
    expect(res.body.data.completeness).toBeGreaterThan(50);
  });

  it('does not expose admin APIs to candidate accounts', async () => {
    const res = await agent.get('/api/v1/admin/dashboard');
    expect(res.status).toBe(403);
  });

  it('manages career preferences', async () => {
    const create = await agent
      .post('/api/v1/profile/preferences')
      .set('x-csrf-token', csrfToken)
      .send({
        name: 'Senior platform engineer',
        type: 'JOB_TITLE',
        value: 'Platform Engineer',
        notes: 'Focus on cloud tooling and monitoring',
      });

    expect(create.status).toBe(201);
    expect(create.body.data.name).toBe('Senior platform engineer');

    const list = await agent.get('/api/v1/profile/preferences').set('x-csrf-token', csrfToken);
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body.data)).toBe(true);
    expect(list.body.data.length).toBeGreaterThan(0);

    const preferenceId = create.body.data.id as string;
    const patch = await agent
      .patch(`/api/v1/profile/preferences/${preferenceId}`)
      .set('x-csrf-token', csrfToken)
      .send({ notes: 'Updated preference note' });
    expect(patch.status).toBe(200);
    expect(patch.body.data.notes).toBe('Updated preference note');
  });

  it('creates structured profile sections and generates editable owned documents', async () => {
    const skill = await agent
      .post('/api/v1/profile/sections/skill')
      .set('x-csrf-token', csrfToken)
      .send({ name: 'TypeScript', level: 'Advanced' });
    expect(skill.status).toBe(201);

    const experience = await agent
      .post('/api/v1/profile/sections/experience')
      .set('x-csrf-token', csrfToken)
      .send({ employer: 'Known Employer', title: 'Backend Engineer', description: 'Built TypeScript APIs' });
    expect(experience.status).toBe(201);

    const project = await agent.post('/api/v1/profile/sections/project')
      .set('x-csrf-token', csrfToken)
      .send({ name: 'PostgreSQL reporting service', description: 'Built TypeScript APIs for reporting.' });
    expect(project.status).toBe(201);
    const achievement = await agent.post('/api/v1/profile/sections/achievement')
      .set('x-csrf-token', csrfToken)
      .send({ title: 'Improved API reliability', description: 'Reduced failed PostgreSQL requests.' });
    expect(achievement.status).toBe(201);
    const language = await agent.post('/api/v1/profile/sections/language')
      .set('x-csrf-token', csrfToken)
      .send({ name: 'English', level: 'Professional' });
    expect(language.status).toBe(201);
    const education = await agent.post('/api/v1/profile/sections/education')
      .set('x-csrf-token', csrfToken)
      .send({ institution: 'Test University', qualification: 'Bachelor of Science', fieldOfStudy: 'Computer Science' });
    expect(education.status).toBe(201);

    const match = await agent.get(`/api/v1/profile/jobs/${jobId}/match`);
    expect(match.status).toBe(200);
    expect(match.body.data.evidence.projects).toContainEqual(expect.objectContaining({ project: 'PostgreSQL reporting service' }));
    expect(match.body.data.evidence.achievements).toContainEqual(expect.objectContaining({ achievement: 'Improved API reliability' }));
    expect(match.body.data.evidence.languages).toContainEqual(expect.objectContaining({ language: 'English', level: 'Professional' }));
    expect(match.body.data.evidence.experienceLevel).toMatchObject({ vacancyLevel: 'SENIOR', candidateYearsExperience: 7, minimumReferenceYears: 8, assessment: 'below_reference' });
    expect(match.body.data.evidence.qualificationMentions).toContainEqual(expect.objectContaining({ kind: 'BACHELOR', status: 'matched', matchedProfileItems: expect.arrayContaining([expect.stringContaining('Bachelor of Science')]) }));
    expect(match.body.data.missingTerms).not.toContain('english');

    const qualificationGapJob = await prisma.job.create({
      data: {
        sourceId,
        canonicalUrl: 'https://career-test.example/jobs/research-director',
        slug: `career-test-qualification-${Date.now()}`,
        title: 'Research Director',
        descriptionText: 'PhD in Physics is preferred.',
        employmentType: 'FULL_TIME',
        experienceLevel: 'EXECUTIVE',
        status: 'ACTIVE',
        reviewStatus: 'APPROVED',
        contentHash: `career-test-qualification-${Date.now()}`,
        isDemo: false,
      },
    });
    qualificationGapJobId = qualificationGapJob.id;
    const qualificationGap = await agent.get(`/api/v1/profile/jobs/${qualificationGapJob.id}/match`);
    expect(qualificationGap.status).toBe(200);
    expect(qualificationGap.body.data.evidence.qualificationMentions).toContainEqual(expect.objectContaining({ kind: 'DOCTORATE', status: 'not_found', matchedProfileItems: [] }));

    const cv = await agent
      .post('/api/v1/profile/cvs/generate')
      .set('x-csrf-token', csrfToken)
      .send({ name: 'Backend CV', jobId, template: 'modern' });
    expect(cv.status).toBe(201);
    expect(cv.body.data.content.tailoredJob.title).toBe('Backend Engineer');
    expect(cv.body.data.template).toBe('modern');
    cvId = cv.body.data.id;

    const letter = await agent
      .post('/api/v1/profile/letters/generate')
      .set('x-csrf-token', csrfToken)
      .send({ jobId });
    expect(letter.status).toBe(201);
    expect(letter.body.data.content).toContain('Backend Engineer');
    expect(letter.body.data.content).toContain('TypeScript');
    letterId = letter.body.data.id;

    const savedLetter = await agent
      .patch(`/api/v1/profile/letters/${letterId}`)
      .set('x-csrf-token', csrfToken)
      .send({ content: `${letter.body.data.content}\nEdited by candidate.` });
    expect(savedLetter.status).toBe(200);

    const exported = await agent.get(`/api/v1/profile/cvs/${cvId}/export`);
    expect(exported.status).toBe(200);
    expect(exported.headers['content-type']).toContain('text/html');
    expect(exported.text).toContain('Print / Save PDF');
    expect(exported.text).toContain('@page{size:A4;margin:18mm 17mm 20mm}');
    expect(exported.text).toContain('header{border-left:5px solid #d56a32');

    const recommendations = await agent.get('/api/v1/profile/jobs/recommendations');
    expect(recommendations.status).toBe(200);
    expect(recommendations.body.data.some((item: { job: { id: string }; match: { score: number } }) => item.job.id === jobId && item.match.score > 0)).toBe(true);
    expect(recommendations.body.data.length).toBeLessThanOrEqual(5);
    const recommendationScores = recommendations.body.data.map((item: { match: { score: number } }) => item.match.score);
    expect(recommendationScores).toEqual([...recommendationScores].sort((left: number, right: number) => right - left));

    const roadmap = await agent.get(`/api/v1/profile/career-roadmap?jobId=${jobId}`);
    expect(roadmap.status).toBe(200);
    expect(roadmap.body.data.roadmap.target).toMatchObject({ id: jobId, title: 'Backend Engineer' });
    expect(roadmap.body.data.roadmap.potentialGaps.length).toBeGreaterThan(0);
    expect(roadmap.body.data.roadmap.trainingRecommendations.length).toBeGreaterThan(0);
    expect(roadmap.body.data.roadmap.milestones.length).toBeGreaterThan(0);
    expect(roadmap.body.data.roadmap.methodology).toContain('does not prove a skill deficit');
  });

  it('generates a letter linked to an application owned by the candidate', async () => {
    const profile = await prisma.candidateProfile.findUnique({ where: { userId: profileUserId }, select: { id: true } });
    if (!profile) throw new Error('Candidate profile not found for application-linked letter test');
    const application = await prisma.jobApplication.create({
      data: {
        profileId: profile.id,
        jobId,
        referenceNumber: `WJ-LETTER-${Date.now()}`,
        applicationType: 'EXTERNAL',
        submissionMethod: 'EMPLOYER_WEBSITE',
      },
    });
    linkedApplicationId = application.id;

    const letter = await agent.post('/api/v1/profile/letters/generate')
      .set('x-csrf-token', csrfToken)
      .send({ applicationId: application.id, style: 'concise' });
    expect(letter.status).toBe(201);
    expect(letter.body.data.applicationId).toBe(application.id);
    expect(letter.body.data.jobId).toBe(jobId);
    expect(letter.body.data.content).toContain('Please consider my application');

    const mismatchedVacancy = await agent.post('/api/v1/profile/letters/generate')
      .set('x-csrf-token', csrfToken)
      .send({ applicationId: application.id, jobId: '00000000-0000-4000-8000-000000000099' });
    expect(mismatchedVacancy.status).toBe(400);

    const regenerated = await agent.post(`/api/v1/profile/letters/${letter.body.data.id}/regenerate`)
      .set('x-csrf-token', csrfToken)
      .send({ style: 'warm' });
    expect(regenerated.status).toBe(200);
    expect(regenerated.body.data.applicationId).toBe(application.id);
    expect(regenerated.body.data.content).toContain('I am interested in applying');

    const afterApplying = await agent.get('/api/v1/profile/jobs/recommendations');
    expect(afterApplying.status).toBe(200);
    expect(afterApplying.body.data.some((item: { job: { id: string } }) => item.job.id === jobId)).toBe(false);
  });

  it('returns owner-scoped premium application insights with response and conversion definitions', async () => {
    const profile = await prisma.candidateProfile.findUnique({ where: { userId: profileUserId }, select: { id: true } });
    if (!profile || !linkedApplicationId) throw new Error('Candidate profile or linked application missing for analytics test');
    const analyticsActor = await prisma.user.create({
      data: {
        email: `career-analytics-admin-${Date.now()}@test.local`,
        name: 'Analytics Test Admin',
        passwordHash: await hashPassword('analytics-test-password-2026'),
        role: 'ADMIN',
      },
    });
    analyticsActorId = analyticsActor.id;
    expect((await agent.get('/api/v1/impact/personal')).status).toBe(403);
    await prisma.premiumWhitelist.create({ data: { userId: profileUserId, reason: 'Analytics integration test', grantedByUserId: analyticsActorId } });
    expect((await agent.post('/api/v1/impact/search-activity').set('x-csrf-token', csrfToken).send({ hasKeyword: true })).status).toBe(204);
    expect((await agent.post('/api/v1/impact/search-activity').set('x-csrf-token', csrfToken).send({ hasKeyword: false })).status).toBe(204);
    expect((await agent.post('/api/v1/impact/search-activity').set('x-csrf-token', csrfToken).send({ hasKeyword: true, q: 'raw private query' })).status).toBe(400);
    await prisma.jobApplication.update({ where: { id: linkedApplicationId }, data: { status: 'UNDER_REVIEW', submittedAt: new Date() } });
    await prisma.applicationStatusHistory.create({
      data: { applicationId: linkedApplicationId, previousStatus: 'SUBMITTED', newStatus: 'UNDER_REVIEW', actorUserId: analyticsActorId },
    });

    const insights = await agent.get('/api/v1/impact/personal');
    expect(insights.status).toBe(200);
    expect(insights.body.data.applications).toMatchObject({ totalTracked: 1, submitted: 1, byStatus: { UNDER_REVIEW: 1 } });
    expect(insights.body.data.responses).toMatchObject({ staffRecorded: 1, ratePercent: 100 });
    expect(insights.body.data.responses.definition).toContain('Candidate-entered external tracking statuses are excluded');
    expect(insights.body.data.recentStatusChanges[0]).toMatchObject({ applicationId: linkedApplicationId, status: 'UNDER_REVIEW', jobTitle: 'Backend Engineer' });
    expect(insights.body.data.conversions.submittedToInterviewPercent).toBe(0);
    expect(insights.body.data.conversions.interviewToOfferPercent).toBeNull();
    expect(insights.body.data.methodology.join(' ')).toContain('null when its denominator is zero');

    await prisma.applicationStatusHistory.createMany({ data: [
      { applicationId: linkedApplicationId, previousStatus: 'UNDER_REVIEW', newStatus: 'ASSESSMENT', actorUserId: analyticsActorId },
      { applicationId: linkedApplicationId, previousStatus: 'ASSESSMENT', newStatus: 'INTERVIEW_SCHEDULED', actorUserId: analyticsActorId },
    ] });
    await prisma.jobApplication.update({ where: { id: linkedApplicationId }, data: { status: 'INTERVIEW_SCHEDULED' } });
    await prisma.interview.create({ data: {
      applicationId: linkedApplicationId,
      title: 'Technical interview',
      type: 'VIDEO',
      startsAt: new Date(Date.now() + 86_400_000),
      timezone: 'Africa/Addis_Ababa',
      createdByUserId: analyticsActorId,
    } });
    const withInterview = await agent.get('/api/v1/impact/personal');
    expect(withInterview.status).toBe(200);
    expect(withInterview.body.data.conversions).toMatchObject({ assessmentApplications: 1, interviewApplications: 1, submittedToInterviewPercent: 100, interviewToOfferPercent: 0 });
    expect(withInterview.body.data.interviews.upcoming).toHaveLength(1);
    expect(withInterview.body.data.recentStatusChanges.some((event: { status: string }) => event.status === 'INTERVIEW_SCHEDULED')).toBe(true);
    expect(withInterview.body.data.searchActivity).toMatchObject({ searchesLast30Days: 2, keywordSearchesLast30Days: 1 });
    expect(withInterview.body.data.searchActivity.privacy).toContain('Raw search text is not stored');
  });

  it('does not expose saved documents to another candidate', async () => {
    secondAgent = request.agent(app);
    const secondEmail = `career-test-other-${Date.now()}@test.local`;
    const secondUser = await prisma.user.create({
      data: {
        email: secondEmail,
        name: 'Other Candidate',
        passwordHash: await hashPassword('other-candidate-password-2026'),
        role: 'CANDIDATE',
        candidateProfile: { create: {} },
      },
    });
    secondUserId = secondUser.id;
    const login = await secondAgent.post('/api/v1/admin/auth/candidate/login').send({
      email: secondEmail,
      password: 'other-candidate-password-2026',
    });
    expect(login.status).toBe(200);
    const secondCookies = login.headers['set-cookie'];
    const secondCsrfToken = (Array.isArray(secondCookies) ? secondCookies : [secondCookies])
      .find((cookie: string) => cookie.startsWith('wj_csrf='))
      ?.split(';')[0]
      ?.split('=')[1] ?? '';

    expect((await secondAgent.get(`/api/v1/profile/cvs/${cvId}`)).status).toBe(404);
    const secondCandidateMatch = await secondAgent.get(`/api/v1/profile/jobs/${jobId}/match`);
    expect(secondCandidateMatch.status).toBe(200);
    expect(secondCandidateMatch.body.data.evidence.experienceLevel.assessment).toBe('not_enough_data');
    expect(secondCandidateMatch.body.data.evidence.qualificationMentions).toContainEqual(expect.objectContaining({ kind: 'BACHELOR', status: 'not_found' }));
    expect((await secondAgent.patch(`/api/v1/profile/cvs/${cvId}`).set('x-csrf-token', secondCsrfToken).send({ name: 'Stolen CV' })).status).toBe(404);
    expect((await secondAgent.delete(`/api/v1/profile/cvs/${cvId}`).set('x-csrf-token', secondCsrfToken)).status).toBe(404);
    expect((await secondAgent.get(`/api/v1/profile/letters/${letterId}`)).status).toBe(404);
    const foreignApplicationLetter = await secondAgent.post('/api/v1/profile/letters/generate')
      .set('x-csrf-token', secondCsrfToken)
      .send({ applicationId: linkedApplicationId });
    expect(foreignApplicationLetter.status).toBe(404);
    expect((await secondAgent.patch(`/api/v1/profile/letters/${letterId}`).set('x-csrf-token', secondCsrfToken).send({ content: 'Unauthorized edit' })).status).toBe(404);
    expect((await secondAgent.delete(`/api/v1/profile/letters/${letterId}`).set('x-csrf-token', secondCsrfToken)).status).toBe(404);
    const ownerProfile = await agent.get('/api/v1/profile/');
    const ownedSkillId = ownerProfile.body.data.skills[0].id as string;
    expect((await secondAgent.patch(`/api/v1/profile/sections/skill/${ownedSkillId}`).set('x-csrf-token', secondCsrfToken).send({ name: 'Changed by another user' })).status).toBe(404);
    expect((await secondAgent.delete(`/api/v1/profile/sections/skill/${ownedSkillId}`).set('x-csrf-token', secondCsrfToken)).status).toBe(404);
  });

  it('returns a graceful message when AI is disabled', async () => {
    const res = await agent
      .post('/api/v1/profile/assistant')
      .set('x-csrf-token', csrfToken)
      .send({
        prompt: 'Help me draft a career summary based on my experience.',
        mode: 'career',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('AI_CONSENT_REQUIRED');
  });

  it('does not call AI without consent or persist usage for blocked requests', async () => {
    const usageCount = await prisma.aiUsageLog.count({ where: { userId: profileUserId } });
    const blocked = await agent
      .post('/api/v1/profile/assistant')
      .set('x-csrf-token', csrfToken)
      .send({ prompt: 'candidate@example.test phone +251 911 123 456', mode: 'career' });
    expect(blocked.status).toBe(403);
    expect(await prisma.aiUsageLog.count({ where: { userId: profileUserId } })).toBe(usageCount);
  });

  it('records sanitized provider failures without storing candidate prompt content', async () => {
    const previous = {
      AI_ENABLED: env.AI_ENABLED,
      AI_PRIMARY_FREE_CONFIRMED: env.AI_PRIMARY_FREE_CONFIRMED,
      GEMINI_API_KEY: env.GEMINI_API_KEY,
      AI_FALLBACK_ENABLED: env.AI_FALLBACK_ENABLED,
    };
    env.AI_ENABLED = true;
    env.AI_PRIMARY_FREE_CONFIRMED = true;
    env.GEMINI_API_KEY = 'test-only-provider-key';
    env.AI_FALLBACK_ENABLED = false;
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('simulated provider outage')));
    try {
      await agent.patch('/api/v1/profile/').set('x-csrf-token', csrfToken).send({ externalAiConsent: true });
      const prompt = 'candidate-private@example.test phone +251 911 123 456';
      const response = await agent.post('/api/v1/profile/assistant').set('x-csrf-token', csrfToken).send({ prompt, mode: 'career' });

      expect(response.status).toBe(200);
      expect(response.body.data.ok).toBe(false);
      const usage = await prisma.aiUsageLog.findFirst({ where: { userId: profileUserId }, orderBy: { createdAt: 'desc' } });
      expect(usage?.status).toBe('ERROR');
      expect(usage?.provider).toBe('gemini');
      expect(usage?.requestHash).not.toContain('candidate-private@example.test');
      expect(JSON.stringify(usage?.safeMetadata)).not.toContain(prompt);
    } finally {
      env.AI_ENABLED = previous.AI_ENABLED;
      env.AI_PRIMARY_FREE_CONFIRMED = previous.AI_PRIMARY_FREE_CONFIRMED;
      env.GEMINI_API_KEY = previous.GEMINI_API_KEY;
      env.AI_FALLBACK_ENABLED = previous.AI_FALLBACK_ENABLED;
      vi.unstubAllGlobals();
    }
  });

  it('keeps candidate profiles private by default and exposes only opted-in public fields', async () => {
    const current = await agent.get('/api/v1/profile/');
    expect(current.status).toBe(200);
    const originalStatus = current.body.data.status;
    const originalHeadline = current.body.data.headline;
    const originalSummary = current.body.data.summary;
    const profileId = current.body.data.id;
    try {
      const privateUpdate = await agent.patch('/api/v1/profile/').set('x-csrf-token', csrfToken).send({ status: 'ACTIVE', recruiterDiscoverable: false, headline: 'Systems Engineer', summary: 'Contact candidate@example.test or call +251 911 123 456.' });
      expect(privateUpdate.status).toBe(200);
      const hidden = await request(app).get('/api/v1/candidates');
      expect(hidden.status).toBe(200);
      expect(hidden.body.data.some((item: { id: string }) => item.id === profileId)).toBe(false);

      const visibleUpdate = await agent.patch('/api/v1/profile/').set('x-csrf-token', csrfToken).send({ recruiterDiscoverable: true });
      expect(visibleUpdate.status).toBe(200);
      const directory = await request(app).get('/api/v1/candidates?q=Systems%20Engineer');
      expect(directory.status).toBe(200);
      expect(directory.body.data.some((item: { id: string }) => item.id === profileId)).toBe(true);

      const publicProfile = await request(app).get(`/api/v1/candidates/${profileId}`);
      expect(publicProfile.status).toBe(200);
      expect(publicProfile.body.data.summary).toContain('[email hidden]');
      expect(publicProfile.body.data.summary).toContain('[phone hidden]');
      expect(publicProfile.body.data).not.toHaveProperty('user');
      expect(publicProfile.body.data).not.toHaveProperty('cvVersions');
      expect(publicProfile.body.data).not.toHaveProperty('applications');

      const analytics = await agent.get('/api/v1/profile/visibility/analytics');
      expect(analytics.status).toBe(200);
      expect(analytics.body.data.recruiterDiscoverable).toBe(true);
      expect(analytics.body.data.totalViews30Days).toBeGreaterThanOrEqual(1);
      expect(analytics.body.data.totalImpressions30Days).toBeGreaterThanOrEqual(1);
      expect(analytics.body.data.daily.some((item: { impressions: number }) => item.impressions >= 1)).toBe(true);
    } finally {
      await agent.patch('/api/v1/profile/').set('x-csrf-token', csrfToken).send({ status: originalStatus, recruiterDiscoverable: false, headline: originalHeadline, summary: originalSummary });
    }
  });

  it('publishes a private-by-default shareable portfolio without exposing account records', async () => {
    const slug = `career-test-${Date.now()}`;
    const hiddenUpdate = await agent.patch('/api/v1/profile/').set('x-csrf-token', csrfToken).send({
      portfolioSlug: slug,
      portfolioVisible: false,
      recruiterDiscoverable: false,
      summary: 'Portfolio biography with candidate@example.test.',
    });
    expect(hiddenUpdate.status).toBe(200);
    expect((await request(app).get(`/api/v1/portfolio/${slug}`)).status).toBe(404);

    const published = await agent.patch('/api/v1/profile/').set('x-csrf-token', csrfToken).send({ portfolioVisible: true });
    expect(published.status).toBe(200);
    const response = await request(app).get(`/api/v1/portfolio/${slug}`);
    expect(response.status).toBe(200);
    expect(response.body.data.summary).toContain('[email hidden]');
    expect(response.body.data).not.toHaveProperty('user');
    expect(response.body.data).not.toHaveProperty('email');
    expect(response.body.data).not.toHaveProperty('cvVersions');
    expect(response.body.data).not.toHaveProperty('applications');
    expect(response.body.data).not.toHaveProperty('userId');

    const privateAgain = await agent.patch('/api/v1/profile/').set('x-csrf-token', csrfToken).send({ portfolioVisible: false });
    expect(privateAgain.status).toBe(200);
    expect((await request(app).get(`/api/v1/portfolio/${slug}`)).status).toBe(404);
  });

  it('rejects AI requests at the configured daily limit before calling a provider', async () => {
    await prisma.aiUsageLog.createMany({
      data: Array.from({ length: env.AI_DAILY_REQUEST_LIMIT }, () => ({
        profileId: null,
        userId: profileUserId,
        provider: 'unavailable',
        model: 'unavailable',
        operation: 'quota_test',
        status: 'ERROR',
      })),
    });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    try {
      const response = await agent.post('/api/v1/profile/assistant').set('x-csrf-token', csrfToken).send({ prompt: 'Check quota', mode: 'career' });
      expect(response.status).toBe(429);
      expect(response.body.error.code).toBe('AI_DAILY_LIMIT_REACHED');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
