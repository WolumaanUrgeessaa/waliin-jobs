import request from 'supertest';
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { hashPassword } from '../src/lib/password.js';
import { env } from '../src/config/env.js';
import { isPublishingEnabledAtRuntime } from '../src/telegram/client.js';

const testPrefix = `employer-access-${randomUUID()}`;
const adminEmail = `${testPrefix}-admin@test.local`;
const adminPassword = randomBytes(32).toString('base64url');
const invitedEmail = `${testPrefix}-owner@test.local`;
const otherEmail = `${testPrefix}-other@test.local`;
const invitedPassword = 'employer-invite-password-42';

let adminAgent: ReturnType<typeof request.agent>;
let employerAgent: ReturnType<typeof request.agent>;
let adminCsrf = '';
const organizationIds: string[] = [];
const jobIds: string[] = [];
let adminUserId = '';
let employerUserId = '';
let candidateUserId = '';
let employerCsrf = '';
let invitationToken = '';

function extractCsrf(res: request.Response): string {
  const setCookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  const csrfCookie = setCookies?.find((cookie) => cookie.startsWith('wj_csrf='));
  const value = csrfCookie?.split(';')[0]?.split('=')[1];
  if (!value) throw new Error('wj_csrf cookie was not set on login');
  return decodeURIComponent(value);
}

function tokenFromInviteUrl(value: string): string {
  const url = new URL(value);
  const token = new URLSearchParams(url.hash.slice(1)).get('token');
  if (!token) throw new Error('Employer invitation link did not contain a fragment token');
  return token;
}

beforeAll(async () => {
  const adminUser = await prisma.user.create({
    data: {
      email: adminEmail,
      name: 'Employer Access Test Administrator',
      role: 'ADMIN',
      passwordHash: await hashPassword(adminPassword),
      isActive: true,
    },
    select: { id: true },
  });
  adminUserId = adminUser.id;
  adminAgent = request.agent(app);
  const login = await adminAgent.post('/api/v1/admin/auth/login').send({ email: adminEmail, password: adminPassword });
  expect(login.status).toBe(200);
  adminCsrf = extractCsrf(login);
  employerAgent = request.agent(app);
}, 60_000);

afterAll(async () => {
  if (jobIds.length) {
    await prisma.job.deleteMany({ where: { id: { in: jobIds } } });
  }
  if (organizationIds.length) {
    await prisma.employerOrganization.deleteMany({ where: { id: { in: organizationIds } } });
  }
  const testUserIds = [adminUserId, employerUserId, candidateUserId].filter(Boolean);
  if (testUserIds.length) {
    await prisma.auditLog.deleteMany({ where: { actorUserId: { in: testUserIds } } });
  }
  if (candidateUserId) await prisma.user.deleteMany({ where: { id: candidateUserId } });
  if (employerUserId) await prisma.user.deleteMany({ where: { id: employerUserId } });
  if (adminUserId) await prisma.user.deleteMany({ where: { id: adminUserId } });
});

describe('employer organization onboarding and tenant access', () => {
  it('accepts a one-time admin invite and denies access to another organization', async () => {
    const created = await adminAgent
      .post('/api/v1/admin/employers')
      .set('x-csrf-token', adminCsrf)
      .send({ name: `${testPrefix} Primary`, ownerEmail: invitedEmail });
    expect(created.status).toBe(201);
    const organizationId = created.body.data.organization.id as string;
    organizationIds.push(organizationId);
    invitationToken = tokenFromInviteUrl(created.body.data.invitation.inviteUrl);

    const other = await adminAgent
      .post('/api/v1/admin/employers')
      .set('x-csrf-token', adminCsrf)
      .send({ name: `${testPrefix} Other`, ownerEmail: otherEmail });
    expect(other.status).toBe(201);
    const otherOrganizationId = other.body.data.organization.id as string;
    organizationIds.push(otherOrganizationId);

    const preview = await request(app)
      .post('/api/v1/employer/auth/invitations/preview')
      .send({ token: invitationToken });
    expect(preview.status).toBe(200);
    expect(preview.body.data.email).toBe(invitedEmail);
    expect(preview.body.data.organization.id).toBe(organizationId);
    expect(preview.body.data).not.toHaveProperty('token');

    const accepted = await employerAgent
      .post('/api/v1/employer/auth/invitations/accept')
      .send({ token: invitationToken, name: 'Invited Employer Owner', password: invitedPassword });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.user.role).toBe('EMPLOYER');
    employerUserId = accepted.body.data.user.id;
    employerCsrf = extractCsrf(accepted);

    const workspaces = await employerAgent.get('/api/v1/employer/organizations');
    expect(workspaces.status).toBe(200);
    expect(workspaces.body.data.map((organization: { id: string }) => organization.id)).toEqual([organizationId]);
    expect(workspaces.body.data[0].role).toBe('OWNER');

    const crossTenant = await employerAgent.get(`/api/v1/employer/organizations/${otherOrganizationId}`);
    expect(crossTenant.status).toBe(404);

    const jobPayload = {
      title: `${testPrefix} Organization Vacancy`,
      descriptionText: 'A test vacancy description with enough detail for employer submission validation.',
      locationText: 'Addis Ababa, Ethiopia',
      region: 'Addis Ababa',
      city: 'Addis Ababa',
      employmentType: 'FULL_TIME',
      experienceLevel: 'MID',
      applicationMode: 'DIRECT',
    };
    const invalidSubmission = await employerAgent
      .post(`/api/v1/employer/organizations/${organizationId}/jobs`)
      .set('x-csrf-token', employerCsrf)
      .send({ ...jobPayload, title: '', salaryMin: 100, salaryMax: 50 });
    expect(invalidSubmission.status).toBe(400);

    const deniedSubmission = await employerAgent
      .post(`/api/v1/employer/organizations/${otherOrganizationId}/jobs`)
      .set('x-csrf-token', employerCsrf)
      .send(jobPayload);
    expect(deniedSubmission.status).toBe(404);

    const submitted = await employerAgent
      .post(`/api/v1/employer/organizations/${organizationId}/jobs`)
      .set('x-csrf-token', employerCsrf)
      .send(jobPayload);
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.reviewStatus).toBe('PENDING');
    expect(submitted.body.data.status).toBe('ACTIVE');
    const submittedJobId = submitted.body.data.id as string;
    const submittedJobSlug = submitted.body.data.slug as string;
    jobIds.push(submittedJobId);

    const ownJobs = await employerAgent.get(`/api/v1/employer/organizations/${organizationId}/jobs`);
    expect(ownJobs.status).toBe(200);
    expect(ownJobs.body.data.map((job: { id: string }) => job.id)).toContain(submittedJobId);
    const otherJobs = await employerAgent.get(`/api/v1/employer/organizations/${otherOrganizationId}/jobs`);
    expect(otherJobs.status).toBe(404);

    const adminQueue = await adminAgent.get(`/api/v1/admin/jobs?reviewStatus=PENDING&q=${encodeURIComponent(jobPayload.title)}`);
    expect(adminQueue.status).toBe(200);
    expect(adminQueue.body.data.some((job: { id: string; reviewStatus: string }) => job.id === submittedJobId && job.reviewStatus === 'PENDING')).toBe(true);

    const pendingPublicDetail = await request(app).get(`/api/v1/jobs/${submittedJobSlug}`);
    expect(pendingPublicDetail.status).toBe(404);
    const pendingSearch = await request(app).get('/api/v1/jobs').query({ q: jobPayload.title });
    expect(pendingSearch.status).toBe(200);
    expect(pendingSearch.body.data.some((job: { id: string }) => job.id === submittedJobId)).toBe(false);

    if (isPublishingEnabledAtRuntime()) {
      // Avoid any configured Telegram side effect during tests; this fixture is owned by this test.
      await prisma.job.update({ where: { id: submittedJobId }, data: { reviewStatus: 'APPROVED' } });
    } else {
      const approved = await adminAgent
        .post(`/api/v1/admin/jobs/${submittedJobId}/approve`)
        .set('x-csrf-token', adminCsrf)
        .send({});
      expect(approved.status).toBe(200);
      expect(approved.body.data.reviewStatus).toBe('APPROVED');
    }
    const approvedPublicDetail = await request(app).get(`/api/v1/jobs/${submittedJobSlug}`);
    expect(approvedPublicDetail.status).toBe(200);
    expect(approvedPublicDetail.body.data.id).toBe(submittedJobId);
    const approvedSearch = await request(app).get('/api/v1/jobs').query({ q: jobPayload.title });
    expect(approvedSearch.status).toBe(200);
    expect(approvedSearch.body.data.some((job: { id: string }) => job.id === submittedJobId)).toBe(true);

    const candidate = await prisma.user.create({
      data: { email: `${testPrefix}-candidate@test.local`, name: 'Pipeline Candidate', role: 'CANDIDATE', isActive: true },
      select: { id: true },
    });
    candidateUserId = candidate.id;
    const candidateProfile = await prisma.candidateProfile.create({
      data: { userId: candidate.id, status: 'ACTIVE', headline: 'Pipeline test candidate' },
      select: { id: true },
    });
    const directApplication = await prisma.jobApplication.create({
      data: {
        referenceNumber: `E1-${randomUUID()}`,
        profileId: candidateProfile.id,
        jobId: submittedJobId,
        applicationType: 'DIRECT',
        submissionMethod: 'IN_APP',
        status: 'SUBMITTED',
        submittedAt: new Date(),
        consentAcceptedAt: new Date(),
        statusHistory: { create: { newStatus: 'SUBMITTED', actorUserId: candidate.id, explanation: 'Candidate submitted a direct application.' } },
        documents: { create: { documentType: 'CV', snapshot: { name: 'Pipeline CV', content: { summary: 'Test CV snapshot' } } } },
      },
      select: { id: true },
    });
    await prisma.applicationNote.create({
      data: { applicationId: directApplication.id, authorUserId: candidate.id, content: 'Candidate-private note; never expose to the employer.', isPrivate: true },
    });

    const submittedJob = await prisma.job.findUnique({ where: { id: submittedJobId }, select: { sourceId: true } });
    if (!submittedJob) throw new Error('Employer job fixture was not found');
    const externalTrackingJob = await prisma.job.create({
      data: {
        sourceId: submittedJob.sourceId,
        employerOrganizationId: organizationId,
        sourceExternalId: `pipeline-${randomUUID()}`,
        canonicalUrl: `https://example.test/jobs/${randomUUID()}`,
        applyUrl: 'https://example.test/careers/apply',
        slug: `pipeline-${randomUUID()}`,
        title: `${testPrefix} External Tracking Vacancy`,
        employerName: 'Pipeline Test Organization',
        descriptionText: 'A separate test vacancy for candidate-controlled external tracking records.',
        locationText: 'Addis Ababa, Ethiopia',
        status: 'ACTIVE',
        reviewStatus: 'APPROVED',
        contentHash: randomUUID(),
        applicationMode: 'BOTH',
      },
      select: { id: true, applyUrl: true },
    });
    jobIds.push(externalTrackingJob.id);
    const externalApplication = await prisma.jobApplication.create({
      data: {
        referenceNumber: `E1-${randomUUID()}`,
        profileId: candidateProfile.id,
        jobId: externalTrackingJob.id,
        applicationType: 'EXTERNAL',
        submissionMethod: 'EMPLOYER_WEBSITE',
        status: 'SUBMITTED',
        externalDestination: externalTrackingJob.applyUrl,
        externalSubmittedAt: new Date(),
        submittedAt: new Date(),
      },
      select: { id: true },
    });

    const pipeline = await employerAgent
      .get(`/api/v1/employer/organizations/${organizationId}/applications`)
      .query({ status: 'SUBMITTED', jobId: submittedJobId, q: 'Pipeline test candidate' });
    expect(pipeline.status).toBe(200);
    expect(pipeline.body.meta.total).toBe(1);
    expect(pipeline.body.data.map((application: { id: string }) => application.id)).toContain(directApplication.id);
    expect(pipeline.body.data.map((application: { id: string }) => application.id)).not.toContain(externalApplication.id);
    expect(pipeline.body.data[0].profile.user).not.toHaveProperty('email');
    expect(pipeline.body.data[0].allowedNextStatuses).toContain('SHORTLISTED');

    const applicationDetail = await employerAgent.get(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}`);
    expect(applicationDetail.status).toBe(200);
    expect(applicationDetail.body.data.profile.user.email).toBe(`${testPrefix}-candidate@test.local`);
    expect(applicationDetail.body.data.documents[0].snapshot.name).toBe('Pipeline CV');
    expect(applicationDetail.body.data.notes).toEqual([]);
    const invalidNote = await employerAgent
      .post(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}/notes`)
      .set('x-csrf-token', employerCsrf)
      .send({ content: '   ' });
    expect(invalidNote.status).toBe(400);
    const crossTenantNote = await employerAgent
      .post(`/api/v1/employer/organizations/${otherOrganizationId}/applications/${directApplication.id}/notes`)
      .set('x-csrf-token', employerCsrf)
      .send({ content: 'This note must not cross organization boundaries.' });
    expect(crossTenantNote.status).toBe(404);
    const createdNote = await employerAgent
      .post(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}/notes`)
      .set('x-csrf-token', employerCsrf)
      .send({ content: 'Discussed portfolio relevance with the hiring team.' });
    expect(createdNote.status).toBe(201);
    expect(createdNote.body.data).toMatchObject({
      content: 'Discussed portfolio relevance with the hiring team.',
      author: { id: employerUserId, name: 'Invited Employer Owner' },
    });
    const detailWithNotes = await employerAgent.get(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}`);
    expect(detailWithNotes.status).toBe(200);
    expect(detailWithNotes.body.data.notes).toHaveLength(1);
    expect(detailWithNotes.body.data.notes[0].id).toBe(createdNote.body.data.id);
    expect(detailWithNotes.body.data.notes[0].content).not.toContain('Candidate-private');
    const hiddenExternal = await employerAgent.get(`/api/v1/employer/organizations/${organizationId}/applications/${externalApplication.id}`);
    expect(hiddenExternal.status).toBe(404);
    const crossTenantPipeline = await employerAgent.get(`/api/v1/employer/organizations/${otherOrganizationId}/applications`);
    expect(crossTenantPipeline.status).toBe(404);

    const previousEmailEnabled = env.EMAIL_ENABLED;
    env.EMAIL_ENABLED = false;
    try {
      const invalidTransition = await employerAgent
        .patch(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}/status`)
        .set('x-csrf-token', employerCsrf)
        .send({ status: 'HIRED' });
      expect(invalidTransition.status).toBe(409);
      expect(invalidTransition.body.error.code).toBe('INVALID_STATUS_TRANSITION');

      const statusUpdate = await employerAgent
        .patch(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}/status`)
        .set('x-csrf-token', employerCsrf)
        .send({ status: 'SHORTLISTED', explanation: 'Advanced by the employer pipeline test.' });
      expect(statusUpdate.status).toBe(200);
      expect(statusUpdate.body.data.status).toBe('SHORTLISTED');
      const statusNotification = await prisma.applicationNotificationOutbox.findFirst({
        where: { applicationId: directApplication.id, type: 'APPLICATION_STATUS_CHANGED' },
        select: { recipientUserId: true, status: true, emailStatus: true, dedupeKey: true },
      });
      expect(statusNotification?.recipientUserId).toBe(candidate.id);
      expect(statusNotification?.status).toBe('PENDING');
      expect(statusNotification?.emailStatus).toBe('SKIPPED');
      expect(statusNotification?.dedupeKey).toContain(`application:${directApplication.id}:status:`);

      const interviewStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const interviewPayload = {
        title: 'Employer test interview',
        type: 'VIDEO',
        startsAt: interviewStart,
        timezone: 'Africa/Addis_Ababa',
        meetingUrl: 'https://meet.example.test/employer-access',
      };
      const crossTenantSchedule = await employerAgent
        .post(`/api/v1/employer/organizations/${otherOrganizationId}/applications/${directApplication.id}/interviews`)
        .set('x-csrf-token', employerCsrf)
        .send(interviewPayload);
      expect(crossTenantSchedule.status).toBe(404);

      const externalSchedule = await employerAgent
        .post(`/api/v1/employer/organizations/${organizationId}/applications/${externalApplication.id}/interviews`)
        .set('x-csrf-token', employerCsrf)
        .send(interviewPayload);
      expect(externalSchedule.status).toBe(404);

      const scheduled = await employerAgent
        .post(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}/interviews`)
        .set('x-csrf-token', employerCsrf)
        .send(interviewPayload);
      expect(scheduled.status).toBe(201);
      expect(scheduled.body.data.status).toBe('SCHEDULED');
      expect(scheduled.body.data).not.toHaveProperty('feedback');
      expect(scheduled.body.data).not.toHaveProperty('outcome');
      const interviewId = scheduled.body.data.id as string;

      const crossTenantReschedule = await employerAgent
        .patch(`/api/v1/employer/organizations/${otherOrganizationId}/applications/${directApplication.id}/interviews/${interviewId}`)
        .set('x-csrf-token', employerCsrf)
        .send({ status: 'CANCELLED' });
      expect(crossTenantReschedule.status).toBe(404);

      const scheduledOutbox = await prisma.applicationNotificationOutbox.findFirst({
        where: { applicationId: directApplication.id, dedupeKey: `interview:${interviewId}:scheduled` },
        select: { recipientUserId: true, status: true, emailStatus: true },
      });
      expect(scheduledOutbox?.recipientUserId).toBe(candidate.id);
      expect(scheduledOutbox?.status).toBe('PENDING');
      expect(scheduledOutbox?.emailStatus).toBe('SKIPPED');
      const scheduledApplication = await prisma.jobApplication.findUnique({ where: { id: directApplication.id }, select: { status: true } });
      expect(scheduledApplication?.status).toBe('INTERVIEW_SCHEDULED');
      const interviewHistory = await prisma.applicationStatusHistory.findFirst({
        where: { applicationId: directApplication.id, newStatus: 'INTERVIEW_SCHEDULED' },
        select: { previousStatus: true, actorUserId: true },
      });
      expect(interviewHistory?.previousStatus).toBe('SHORTLISTED');
      expect(interviewHistory?.actorUserId).toBe(employerUserId);

      const rescheduled = await employerAgent
        .patch(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}/interviews/${interviewId}`)
        .set('x-csrf-token', employerCsrf)
        .send({ startsAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(), status: 'RESCHEDULED' });
      expect(rescheduled.status).toBe(200);
      expect(rescheduled.body.data.status).toBe('RESCHEDULED');
      expect(rescheduled.body.data).not.toHaveProperty('feedback');

      const cancelled = await employerAgent
        .patch(`/api/v1/employer/organizations/${organizationId}/applications/${directApplication.id}/interviews/${interviewId}`)
        .set('x-csrf-token', employerCsrf)
        .send({ status: 'CANCELLED' });
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.data.status).toBe('CANCELLED');
      const interviewUpdates = await prisma.applicationNotificationOutbox.findMany({
        where: { applicationId: directApplication.id, dedupeKey: { startsWith: `interview:${interviewId}:updated:` } },
        select: { body: true, status: true, emailStatus: true },
      });
      expect(interviewUpdates.length).toBe(2);
      expect(interviewUpdates.every((notification) => notification.status === 'PENDING' && notification.emailStatus === 'SKIPPED')).toBe(true);
      expect(interviewUpdates.some((notification) => notification.body.includes('has been cancelled'))).toBe(true);
    } finally {
      env.EMAIL_ENABLED = previousEmailEnabled;
    }

    const forbiddenAdmin = await employerAgent
      .get('/api/v1/admin/employers')
      .set('x-csrf-token', extractCsrf(accepted));
    expect(forbiddenAdmin.status).toBe(403);

    const adminOrganizations = await adminAgent.get('/api/v1/admin/employers');
    expect(adminOrganizations.status).toBe(200);
    const ownedOrganization = adminOrganizations.body.data.find((organization: { id: string }) => organization.id === organizationId);
    const ownerMembershipId = ownedOrganization?.members?.[0]?.id as string | undefined;
    expect(ownerMembershipId).toBeTruthy();
    if (!ownerMembershipId) throw new Error('Owner membership fixture was not returned');
    const suspendLastOwner = await adminAgent
      .patch(`/api/v1/admin/employers/${organizationId}/members/${ownerMembershipId}`)
      .set('x-csrf-token', adminCsrf)
      .send({ status: 'SUSPENDED' });
    expect(suspendLastOwner.status).toBe(409);
    expect(suspendLastOwner.body.error.code).toBe('LAST_ACTIVE_OWNER');

    const replay = await request(app)
      .post('/api/v1/employer/auth/invitations/accept')
      .send({ token: invitationToken, name: 'Second Account', password: invitedPassword });
    expect(replay.status).toBe(410);
    expect(replay.body.error.code).toBe('INVITATION_UNAVAILABLE');

    const suspended = await adminAgent
      .patch(`/api/v1/admin/employers/${organizationId}`)
      .set('x-csrf-token', adminCsrf)
      .send({ status: 'SUSPENDED' });
    expect(suspended.status).toBe(200);
    const afterSuspension = await employerAgent.get('/api/v1/employer/organizations');
    expect(afterSuspension.status).toBe(200);
    expect(afterSuspension.body.data).toHaveLength(0);

    const loginAfterSuspension = await request(app)
      .post('/api/v1/employer/auth/login')
      .send({ email: invitedEmail, password: invitedPassword });
    expect(loginAfterSuspension.status).toBe(403);
    expect(loginAfterSuspension.body.error.code).toBe('EMPLOYER_ACCESS_INACTIVE');
  }, 60_000);
});
