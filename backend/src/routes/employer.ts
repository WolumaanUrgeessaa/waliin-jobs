import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import { contentHash } from '../utils/hash.js';
import { slugWithSuffix } from '../utils/slug.js';
import { writeAuditLog } from '../utils/audit.js';
import { httpUrl } from '../utils/url.js';
import type { ApplicationStatus } from '../generated/prisma/client.js';
import { canTransitionApplicationStatus } from '../services/applicationWorkflow.js';
import { createApplicationInterview, employerInterviewUpdateSchema, interviewCreateSchema, updateApplicationInterview } from '../services/applicationInterviews.js';

export const employerRouter = Router();

const EMPLOYER_SOURCE_NAME = 'Waliin Employer Submissions';
const employerJobSchema = z.object({
  title: z.string().trim().min(1).max(300),
  descriptionText: z.string().trim().min(20).max(50_000),
  locationText: z.string().trim().min(1).max(300),
  region: z.string().trim().max(120).nullish(),
  city: z.string().trim().max(120).nullish(),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY', 'VOLUNTEER', 'UNKNOWN']).default('FULL_TIME'),
  experienceLevel: z.enum(['ENTRY', 'MID', 'SENIOR', 'EXECUTIVE', 'NOT_SPECIFIED']).default('NOT_SPECIFIED'),
  salaryMin: z.number().int().min(0).nullish(),
  salaryMax: z.number().int().min(0).nullish(),
  salaryCurrency: z.string().trim().max(10).nullish(),
  deadlineAt: z.coerce.date().optional(),
  applyUrl: httpUrl().nullish(),
  applicationMode: z.enum(['DIRECT', 'EXTERNAL', 'BOTH']).default('DIRECT'),
  applicationEmail: z.string().email().max(320).nullish(),
  applicationInstructions: z.string().trim().max(4000).nullish(),
  requiresCv: z.boolean().default(false),
  requiresApplicationLetter: z.boolean().default(false),
}).superRefine((value, context) => {
  if (value.salaryMin != null && value.salaryMax != null && value.salaryMin > value.salaryMax) {
    context.addIssue({ code: 'custom', path: ['salaryMax'], message: 'Maximum salary must be at least the minimum salary' });
  }
  if (value.applicationMode !== 'DIRECT' && !value.applyUrl) {
    context.addIssue({ code: 'custom', path: ['applyUrl'], message: 'An application URL is required for external applications' });
  }
});

const pipelineStatusValues = ['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'] as const;
const employerStatusTargetValues = ['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED'] as const;
const employerStatusTargets: ApplicationStatus[] = [...employerStatusTargetValues];
const employerApplicationListQuery = z.object({
  status: z.enum(pipelineStatusValues).optional(),
  jobId: z.uuid().optional(),
  q: z.string().trim().max(150).optional(),
  sort: z.enum(['recent', 'oldest']).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
const employerApplicationStatusSchema = z.object({
  status: z.enum(employerStatusTargetValues),
  explanation: z.string().trim().max(2000).nullish(),
});
const employerApplicationNoteSchema = z.object({ content: z.string().trim().min(1).max(4000) });

const employerJobSummary = {
  id: true,
  slug: true,
  title: true,
  region: true,
  city: true,
  status: true,
  reviewStatus: true,
  applicationMode: true,
  createdAt: true,
  postedAt: true,
  deadlineAt: true,
} as const;

const employerApplicationSummary = {
  id: true,
  referenceNumber: true,
  applicationType: true,
  status: true,
  submittedAt: true,
  createdAt: true,
  updatedAt: true,
  job: { select: { id: true, slug: true, title: true, city: true, region: true } },
  profile: { select: { id: true, headline: true, currentTitle: true, user: { select: { id: true, name: true } } } },
} as const;

type EmployerInterviewRecord = {
  id: string;
  title: string;
  type: string;
  startsAt: Date;
  timezone: string;
  location: string | null;
  meetingUrl: string | null;
  instructions: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

function employerInterviewView(interview: EmployerInterviewRecord) {
  return {
    id: interview.id,
    title: interview.title,
    type: interview.type,
    startsAt: interview.startsAt,
    timezone: interview.timezone,
    location: interview.location,
    meetingUrl: interview.meetingUrl,
    instructions: interview.instructions,
    status: interview.status,
    createdAt: interview.createdAt,
    updatedAt: interview.updatedAt,
  };
}

function withAllowedNextStatuses<T extends { status: ApplicationStatus }>(application: T) {
  return {
    ...application,
    allowedNextStatuses: employerStatusTargets.filter((status) => canTransitionApplicationStatus(application.status, status)),
  };
}

function organizationIdParam(value: string): string {
  return z.uuid().parse(value);
}

employerRouter.get('/organizations', async (req, res, next) => {
  try {
    const memberships = await prisma.employerMembership.findMany({
      where: {
        userId: req.user!.id,
        status: 'ACTIVE',
        organization: { status: 'ACTIVE' },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        role: true,
        organization: { select: { id: true, name: true, status: true, createdAt: true } },
      },
    });
    res.json({ data: memberships.map(({ organization, role }) => ({ ...organization, role })) });
  } catch (err) {
    next(err);
  }
});

employerRouter.get('/organizations/:organizationId/jobs', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const membership = await prisma.employerMembership.findFirst({
      where: {
        organizationId,
        userId: req.user!.id,
        status: 'ACTIVE',
        organization: { status: 'ACTIVE' },
      },
      select: { id: true },
    });
    if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');

    const data = await prisma.job.findMany({
      where: { employerOrganizationId: organizationId },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: employerJobSummary,
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

employerRouter.post('/organizations/:organizationId/jobs', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const body = employerJobSchema.parse(req.body);
    const created = await prisma.$transaction(async (tx) => {
      const membership = await tx.employerMembership.findFirst({
        where: {
          organizationId,
          userId: req.user!.id,
          status: 'ACTIVE',
          organization: { status: 'ACTIVE' },
        },
        select: { organization: { select: { id: true, name: true } } },
      });
      if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');

      const source = await tx.jobSource.upsert({
        where: { name: EMPLOYER_SOURCE_NAME },
        update: {},
        create: {
          name: EMPLOYER_SOURCE_NAME,
          baseUrl: env.WEB_BASE_URL,
          sourceType: 'MANUAL',
          permissionStatus: 'PERMITTED',
          enabled: false,
          notes: 'Internal source for employer-submitted vacancies; never used for automated collection.',
        },
        select: { id: true },
      });

      const slug = slugWithSuffix(body.title, randomUUID());
      const now = new Date();
      return tx.job.create({
        data: {
          sourceId: source.id,
          employerOrganizationId: membership.organization.id,
          sourceExternalId: `employer-${membership.organization.id}-${randomUUID()}`,
          canonicalUrl: new URL(`/jobs/${slug}`, env.WEB_BASE_URL).toString(),
          applyUrl: body.applyUrl ?? null,
          slug,
          title: body.title,
          employerName: membership.organization.name,
          descriptionText: body.descriptionText,
          locationText: body.locationText,
          region: body.region?.trim() || null,
          city: body.city?.trim() || null,
          employmentType: body.employmentType,
          experienceLevel: body.experienceLevel,
          salaryMin: body.salaryMin ?? null,
          salaryMax: body.salaryMax ?? null,
          salaryCurrency: body.salaryCurrency?.trim() || (body.salaryMin != null || body.salaryMax != null ? 'ETB' : null),
          postedAt: now,
          deadlineAt: body.deadlineAt ?? null,
          firstSeenAt: now,
          lastSeenAt: now,
          lastCheckedAt: now,
          status: 'ACTIVE',
          reviewStatus: 'PENDING',
          contentHash: contentHash([body.title, membership.organization.name, body.locationText, body.descriptionText]),
          applicationMode: body.applicationMode,
          applicationEmail: body.applicationEmail ?? null,
          applicationInstructions: body.applicationInstructions?.trim() || null,
          requiresCv: body.requiresCv,
          requiresApplicationLetter: body.requiresApplicationLetter,
        },
        select: employerJobSummary,
      });
    });

    await writeAuditLog({
      req,
      action: 'employer.job_submitted',
      entityType: 'job',
      entityId: created.id,
      safeMetadata: { organizationId, applicationMode: created.applicationMode, reviewStatus: created.reviewStatus },
    });
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

employerRouter.get('/organizations/:organizationId/applications', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const query = employerApplicationListQuery.parse(req.query);
    const membership = await prisma.employerMembership.findFirst({
      where: { organizationId, userId: req.user!.id, status: 'ACTIVE', organization: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');

    const where = {
      applicationType: 'DIRECT' as const,
      status: { not: 'DRAFT' as const },
      job: { is: { employerOrganizationId: organizationId, ...(query.jobId ? { id: query.jobId } : {}) } },
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? {
        OR: [
          { referenceNumber: { contains: query.q, mode: 'insensitive' as const } },
          { job: { is: { title: { contains: query.q, mode: 'insensitive' as const } } } },
          { profile: { user: { name: { contains: query.q, mode: 'insensitive' as const } } } },
          { profile: { headline: { contains: query.q, mode: 'insensitive' as const } } },
        ],
      } : {}),
    };
    const [total, applications] = await Promise.all([
      prisma.jobApplication.count({ where }),
      prisma.jobApplication.findMany({
        where,
        select: employerApplicationSummary,
        orderBy: [{ submittedAt: query.sort === 'oldest' ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    res.json({
      data: applications.map(withAllowedNextStatuses),
      meta: { total, page: query.page, pageSize: query.pageSize, totalPages: Math.max(1, Math.ceil(total / query.pageSize)) },
    });
  } catch (err) {
    next(err);
  }
});

employerRouter.get('/organizations/:organizationId/applications/:applicationId', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const applicationId = z.uuid().parse(req.params.applicationId);
    const membership = await prisma.employerMembership.findFirst({
      where: { organizationId, userId: req.user!.id, status: 'ACTIVE', organization: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');

    const application = await prisma.jobApplication.findFirst({
      where: {
        id: applicationId,
        applicationType: 'DIRECT',
        status: { not: 'DRAFT' },
        job: { is: { employerOrganizationId: organizationId } },
      },
      select: {
        id: true,
        referenceNumber: true,
        applicationType: true,
        submissionMethod: true,
        status: true,
        coverMessage: true,
        submittedAt: true,
        consentAcceptedAt: true,
        createdAt: true,
        updatedAt: true,
        job: { select: { id: true, slug: true, title: true, employerName: true, city: true, region: true } },
        profile: {
          select: {
            id: true,
            headline: true,
            currentTitle: true,
            location: true,
            yearsExperience: true,
            user: { select: { id: true, name: true, email: true } },
          },
        },
        documents: {
          select: { id: true, documentType: true, snapshot: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
        statusHistory: {
          select: {
            id: true,
            previousStatus: true,
            newStatus: true,
            explanation: true,
            createdAt: true,
            actor: { select: { name: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
        interviews: {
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
            createdAt: true,
            updatedAt: true,
          },
          orderBy: { startsAt: 'asc' },
        },
        notes: {
          where: { isPrivate: false },
          select: { id: true, content: true, createdAt: true, updatedAt: true, author: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!application) throw new ApiError(404, 'Application not found', 'APPLICATION_NOT_FOUND');
    res.json({ data: withAllowedNextStatuses({ ...application, interviews: application.interviews.map(employerInterviewView) }) });
  } catch (err) {
    next(err);
  }
});

employerRouter.post('/organizations/:organizationId/applications/:applicationId/notes', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const applicationId = z.uuid().parse(req.params.applicationId);
    const payload = employerApplicationNoteSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const membership = await tx.employerMembership.findFirst({
        where: { organizationId, userId: req.user!.id, status: 'ACTIVE', organization: { status: 'ACTIVE' } },
        select: { id: true },
      });
      if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');
      const application = await tx.jobApplication.findFirst({
        where: {
          id: applicationId,
          applicationType: 'DIRECT',
          status: { not: 'DRAFT' },
          job: { is: { employerOrganizationId: organizationId } },
        },
        select: { id: true, referenceNumber: true },
      });
      if (!application) throw new ApiError(404, 'Application not found', 'APPLICATION_NOT_FOUND');
      const note = await tx.applicationNote.create({
        data: { applicationId, authorUserId: req.user!.id, content: payload.content, isPrivate: false },
        select: { id: true, content: true, createdAt: true, updatedAt: true, author: { select: { id: true, name: true } } },
      });
      return { application, note };
    }, { isolationLevel: 'Serializable', timeout: 15_000 });
    await writeAuditLog({
      req,
      action: 'employer.application_note_added',
      entityType: 'job_application',
      entityId: applicationId,
      safeMetadata: { organizationId, referenceNumber: result.application.referenceNumber, noteId: result.note.id, contentLength: payload.content.length },
    });
    res.status(201).json({ data: result.note });
  } catch (err) {
    next(err);
  }
});

employerRouter.post('/organizations/:organizationId/applications/:applicationId/interviews', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const applicationId = z.uuid().parse(req.params.applicationId);
    const payload = interviewCreateSchema.parse(req.body);
    const result = await createApplicationInterview({ organizationId, applicationId, actorUserId: req.user!.id }, payload);
    await writeAuditLog({
      req,
      action: 'employer.application_interview_scheduled',
      entityType: 'job_application',
      entityId: applicationId,
      safeMetadata: { organizationId, referenceNumber: result.referenceNumber, interviewId: result.interview.id },
    });
    res.status(201).json({ data: employerInterviewView(result.interview) });
  } catch (err) {
    next(err);
  }
});

employerRouter.patch('/organizations/:organizationId/applications/:applicationId/interviews/:interviewId', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const applicationId = z.uuid().parse(req.params.applicationId);
    const interviewId = z.uuid().parse(req.params.interviewId);
    const payload = employerInterviewUpdateSchema.parse(req.body);
    const result = await updateApplicationInterview({ organizationId, applicationId, interviewId, actorUserId: req.user!.id }, payload);
    await writeAuditLog({
      req,
      action: 'employer.application_interview_updated',
      entityType: 'job_application',
      entityId: applicationId,
      safeMetadata: { organizationId, referenceNumber: result.referenceNumber, interviewId },
    });
    res.json({ data: employerInterviewView(result.interview) });
  } catch (err) {
    next(err);
  }
});

employerRouter.patch('/organizations/:organizationId/applications/:applicationId/status', async (req, res, next) => {
  try {
    const organizationId = organizationIdParam(req.params.organizationId);
    const applicationId = z.uuid().parse(req.params.applicationId);
    const payload = employerApplicationStatusSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const membership = await tx.employerMembership.findFirst({
        where: { organizationId, userId: req.user!.id, status: 'ACTIVE', organization: { status: 'ACTIVE' } },
        select: { id: true },
      });
      if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');
      const existing = await tx.jobApplication.findFirst({
        where: {
          id: applicationId,
          applicationType: 'DIRECT',
          status: { not: 'DRAFT' },
          job: { is: { employerOrganizationId: organizationId } },
        },
        select: {
          id: true,
          referenceNumber: true,
          status: true,
          profile: { select: { userId: true } },
          job: { select: { title: true } },
        },
      });
      if (!existing) throw new ApiError(404, 'Application not found', 'APPLICATION_NOT_FOUND');
      if (existing.status === payload.status) throw new ApiError(409, 'Application already has that status', 'NO_STATUS_CHANGE');
      if (!canTransitionApplicationStatus(existing.status, payload.status)) {
        throw new ApiError(409, `Cannot move an application from ${existing.status} to ${payload.status}`, 'INVALID_STATUS_TRANSITION');
      }

      const history = await tx.applicationStatusHistory.create({
        data: {
          applicationId,
          previousStatus: existing.status,
          newStatus: payload.status,
          explanation: payload.explanation ?? null,
          actorUserId: req.user!.id,
        },
        select: { id: true },
      });
      const updated = await tx.jobApplication.update({
        where: { id: applicationId },
        data: { status: payload.status },
        select: employerApplicationSummary,
      });
      await tx.applicationNotificationOutbox.create({
        data: {
          recipientUserId: existing.profile.userId,
          applicationId,
          type: 'APPLICATION_STATUS_CHANGED',
          title: 'Application status updated',
          body: `Your application for ${existing.job.title} is now ${payload.status.replaceAll('_', ' ').toLowerCase()}.`,
          href: `/career/applications/${applicationId}`,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
          dedupeKey: `application:${applicationId}:status:${history.id}`,
        },
      });
      return { existing, updated };
    });

    await writeAuditLog({
      req,
      action: 'employer.application_status_updated',
      entityType: 'job_application',
      entityId: applicationId,
      safeMetadata: { organizationId, referenceNumber: result.existing.referenceNumber, previousStatus: result.existing.status, newStatus: payload.status },
    });
    res.json({ data: withAllowedNextStatuses(result.updated) });
  } catch (err) {
    next(err);
  }
});

employerRouter.get('/organizations/:organizationId', async (req, res, next) => {
  try {
    const organizationId = z.uuid().parse(req.params.organizationId);
    const membership = await prisma.employerMembership.findFirst({
      where: {
        organizationId,
        userId: req.user!.id,
        status: 'ACTIVE',
        organization: { status: 'ACTIVE' },
      },
      select: {
        role: true,
        organization: { select: { id: true, name: true, status: true, createdAt: true, updatedAt: true } },
      },
    });
    if (!membership) throw new ApiError(404, 'Employer workspace not found', 'ORGANIZATION_NOT_FOUND');
    res.json({ data: { ...membership.organization, role: membership.role } });
  } catch (err) {
    next(err);
  }
});
