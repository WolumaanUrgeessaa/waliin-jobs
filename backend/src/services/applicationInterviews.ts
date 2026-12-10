import { createHash } from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';
import { canTransitionApplicationStatus } from './applicationWorkflow.js';

export const interviewCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.enum(['PHONE', 'VIDEO', 'IN_PERSON', 'PANEL', 'OTHER']).default('OTHER'),
  startsAt: z.coerce.date(),
  timezone: z.string().trim().min(1).max(100).default('Africa/Addis_Ababa'),
  location: z.string().trim().max(500).nullish(),
  meetingUrl: z.url().max(2000).nullish().refine((value) => !value || ['http:', 'https:'].includes(new URL(value).protocol), 'Meeting URL must use HTTP or HTTPS'),
  instructions: z.string().max(4000).nullish(),
});

export const interviewUpdateSchema = interviewCreateSchema.partial().extend({
  status: z.enum(['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED']).optional(),
  feedback: z.string().max(4000).nullish(),
  outcome: z.string().max(2000).nullish(),
});

export const employerInterviewUpdateSchema = interviewUpdateSchema.omit({ feedback: true, outcome: true });

type InterviewCreateInput = z.infer<typeof interviewCreateSchema>;
type InterviewUpdateInput = z.infer<typeof interviewUpdateSchema>;

type InterviewScope = {
  applicationId: string;
  actorUserId: string;
  organizationId?: string;
};

async function assertEmployerMembership(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], organizationId: string, actorUserId: string) {
  const membership = await tx.employerMembership.findFirst({
    where: {
      organizationId,
      userId: actorUserId,
      status: 'ACTIVE',
      organization: { status: 'ACTIVE' },
    },
    select: { id: true },
  });
  if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');
}

export async function createApplicationInterview(
  scope: InterviewScope,
  payload: InterviewCreateInput,
) {
  return prisma.$transaction(async (tx) => {
    if (scope.organizationId) await assertEmployerMembership(tx, scope.organizationId, scope.actorUserId);
    const application = await tx.jobApplication.findFirst({
      where: {
        id: scope.applicationId,
        ...(scope.organizationId ? {
          applicationType: 'DIRECT',
          status: { not: 'DRAFT' },
          job: { is: { employerOrganizationId: scope.organizationId } },
        } : {}),
      },
      select: {
        id: true,
        status: true,
        referenceNumber: true,
        profile: { select: { userId: true } },
        job: { select: { title: true } },
      },
    });
    if (!application) throw new ApiError(404, 'Application not found', 'APPLICATION_NOT_FOUND');
    if (['HIRED', 'REJECTED', 'WITHDRAWN'].includes(application.status)) {
      throw new ApiError(409, 'An interview cannot be scheduled for a closed application', 'INVALID_STATUS_TRANSITION');
    }
    if (scope.organizationId && application.status !== 'INTERVIEW_SCHEDULED'
      && !canTransitionApplicationStatus(application.status, 'INTERVIEW_SCHEDULED')) {
      throw new ApiError(409, `Cannot schedule an interview while the application is ${application.status}`, 'INVALID_STATUS_TRANSITION');
    }

    const interview = await tx.interview.create({
      data: { ...payload, applicationId: scope.applicationId, createdByUserId: scope.actorUserId },
    });
    if (application.status !== 'INTERVIEW_SCHEDULED') {
      await tx.applicationStatusHistory.create({
        data: {
          applicationId: scope.applicationId,
          previousStatus: application.status,
          newStatus: 'INTERVIEW_SCHEDULED',
          explanation: 'Interview scheduled.',
          actorUserId: scope.actorUserId,
        },
      });
      await tx.jobApplication.update({ where: { id: scope.applicationId }, data: { status: 'INTERVIEW_SCHEDULED' } });
    }
    await tx.applicationNotificationOutbox.create({
      data: {
        recipientUserId: application.profile.userId,
        applicationId: scope.applicationId,
        type: 'INTERVIEW_SCHEDULED',
        title: 'Interview scheduled',
        body: `${application.job.title}: ${interview.title} is scheduled for ${interview.startsAt.toISOString()} (${interview.timezone}).`,
        href: `/career/applications/${scope.applicationId}`,
        emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
        emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
        dedupeKey: `interview:${interview.id}:scheduled`,
      },
    });
    return { interview, referenceNumber: application.referenceNumber };
  });
}

export async function updateApplicationInterview(
  scope: InterviewScope & { interviewId: string },
  payload: InterviewUpdateInput,
) {
  if (Object.keys(payload).length === 0) throw new ApiError(400, 'Provide at least one interview field to update', 'EMPTY_UPDATE');
  return prisma.$transaction(async (tx) => {
    if (scope.organizationId) await assertEmployerMembership(tx, scope.organizationId, scope.actorUserId);
    const existing = await tx.interview.findFirst({
      where: {
        id: scope.interviewId,
        applicationId: scope.applicationId,
        ...(scope.organizationId ? {
          application: { is: {
            applicationType: 'DIRECT',
            status: { not: 'DRAFT' },
            job: { is: { employerOrganizationId: scope.organizationId } },
          } },
        } : {}),
      },
      select: {
        id: true,
        title: true,
        type: true,
        startsAt: true,
        timezone: true,
        location: true,
        meetingUrl: true,
        instructions: true,
        status: true,
        feedback: true,
        outcome: true,
        application: {
          select: {
            referenceNumber: true,
            profile: { select: { userId: true } },
            job: { select: { title: true } },
          },
        },
      },
    });
    if (!existing) throw new ApiError(404, 'Interview not found', 'INTERVIEW_NOT_FOUND');
    const editableFields = ['title', 'type', 'startsAt', 'timezone', 'location', 'meetingUrl', 'instructions', 'status', 'feedback', 'outcome'] as const;
    const changedFields = editableFields.filter((field) => payload[field] !== undefined &&
      (payload[field] instanceof Date ? payload[field]?.getTime() : payload[field]) !==
      (existing[field] instanceof Date ? existing[field]?.getTime() : existing[field]));
    if (changedFields.length === 0) throw new ApiError(409, 'Interview already has these details', 'NO_INTERVIEW_CHANGE');
    const transition = Object.fromEntries(changedFields.map((field) => [field, [existing[field], payload[field]]]));
    const transitionHash = createHash('sha256').update(JSON.stringify(transition)).digest('hex');
    const interview = await tx.interview.update({ where: { id: scope.interviewId }, data: payload });
    const notificationTitle = interview.status === 'CANCELLED' ? 'Interview cancelled'
      : interview.status === 'COMPLETED' ? 'Interview completed' : 'Interview details updated';
    const notificationBody = interview.status === 'CANCELLED'
      ? `${existing.application.job.title}: ${interview.title} has been cancelled.`
      : interview.status === 'COMPLETED'
        ? `${existing.application.job.title}: ${interview.title} has been marked completed.`
        : `${existing.application.job.title}: ${interview.title} has been updated and is scheduled for ${interview.startsAt.toISOString()} (${interview.timezone}).`;
    await tx.applicationNotificationOutbox.upsert({
      where: { dedupeKey: `interview:${interview.id}:updated:${transitionHash}` },
      update: {},
      create: {
        recipientUserId: existing.application.profile.userId,
        applicationId: scope.applicationId,
        type: 'INTERVIEW_UPDATED',
        title: notificationTitle,
        body: notificationBody,
        href: `/career/applications/${scope.applicationId}`,
        emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
        emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
        dedupeKey: `interview:${interview.id}:updated:${transitionHash}`,
      },
    });
    return { interview, referenceNumber: existing.application.referenceNumber };
  });
}
