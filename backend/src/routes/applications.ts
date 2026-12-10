import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';
import type {
  ApplicationStatus,
  ApplicationType,
} from '../generated/prisma/client.js';
import { canCandidateUpdateExternalStatus, isApplicationNoResponse } from '../services/applicationWorkflow.js';

export const applicationsRouter = Router();

const uuidSchema = z.uuid();
const externalMethods = ['EMPLOYER_WEBSITE', 'EMAIL', 'OTHER'] as const;
const candidateExternalStatuses = ['SUBMITTED', 'UNDER_REVIEW', 'WITHDRAWN'] as const;
const activeStatuses: ApplicationStatus[] = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED'];

const listQuerySchema = z.object({
  status: z.enum(['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN']).optional(),
  type: z.enum(['DIRECT', 'EXTERNAL']).optional(),
  q: z.string().trim().max(150).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  sort: z.enum(['recent', 'oldest']).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).refine((query) => !query.dateFrom || !query.dateTo || query.dateFrom <= query.dateTo, {
  path: ['dateTo'], message: 'dateTo must be on or after dateFrom',
});

const directSchema = z.object({
  jobId: uuidSchema,
  cvId: uuidSchema.optional(),
  applicationLetterId: uuidSchema.optional(),
  supportingDocumentIds: z.array(uuidSchema).max(5).default([]),
  coverMessage: z.string().max(4000).nullish(),
  consent: z.literal(true),
});

const externalSchema = z.object({
  jobId: uuidSchema,
  method: z.enum(externalMethods),
  submittedAt: z.coerce.date(),
  confirmed: z.literal(true),
  coverMessage: z.string().max(4000).nullish(),
});

const externalStatusSchema = z.object({
  status: z.enum(candidateExternalStatuses),
  explanation: z.string().max(1000).nullish(),
});

const candidateNoteSchema = z.object({ content: z.string().trim().min(1).max(4000) });
const reminderSchema = z.object({ dueAt: z.coerce.date(), note: z.string().trim().min(1).max(1000) });
const reminderStatusSchema = z.object({ status: z.enum(['COMPLETED', 'CANCELLED']) });

const applicationSelect = {
  id: true,
  referenceNumber: true,
  applicationType: true,
  submissionMethod: true,
  status: true,
  coverMessage: true,
  externalDestination: true,
  externalSubmittedAt: true,
  submittedAt: true,
  withdrawnAt: true,
  consentAcceptedAt: true,
  consentVersion: true,
  createdAt: true,
  updatedAt: true,
  job: {
    select: {
      id: true,
      slug: true,
      title: true,
      employerName: true,
      applyUrl: true,
      applicationEmail: true,
      applicationInstructions: true,
      deadlineAt: true,
    },
  },
  documents: {
    select: {
      id: true,
      documentType: true,
      sourceDocumentId: true,
      snapshot: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' as const },
  },
  statusHistory: {
    select: {
      id: true,
      previousStatus: true,
      newStatus: true,
      explanation: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' as const },
  },
} as const;

async function getProfileId(userId: string): Promise<string> {
  const profile = await prisma.candidateProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new ApiError(404, 'Candidate profile not found', 'PROFILE_NOT_FOUND');
  return profile.id;
}

async function getEligibleJob(jobId: string) {
  const job = await prisma.job.findFirst({
    where: { id: jobId, status: 'ACTIVE', reviewStatus: 'APPROVED' },
    select: {
      id: true,
      title: true,
      applicationMode: true,
      applyUrl: true,
      applicationEmail: true,
      applicationInstructions: true,
      requiresCv: true,
      requiresApplicationLetter: true,
      deadlineAt: true,
    },
  });
  if (!job) throw new ApiError(404, 'Active vacancy not found', 'JOB_NOT_FOUND');
  if (job.deadlineAt && job.deadlineAt.getTime() < Date.now()) {
    throw new ApiError(409, 'This vacancy is past its application deadline', 'APPLICATION_CLOSED');
  }
  return job;
}

function referenceNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `WJ-${date}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

async function ensureNoDuplicate(profileId: string, jobId: string, applicationType: ApplicationType): Promise<void> {
  const existing = await prisma.jobApplication.findUnique({
    where: { profileId_jobId_applicationType: { profileId, jobId, applicationType } },
    select: { id: true, status: true },
  });
  if (existing) {
    const message = activeStatuses.includes(existing.status)
      ? 'You already have an active application for this vacancy'
      : 'A previous application for this vacancy is already recorded; reapplication is not yet available';
    throw new ApiError(409, message, 'DUPLICATE_APPLICATION');
  }
}

applicationsRouter.get('/', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const query = listQuerySchema.parse(req.query);
    const dateFilter = query.dateFrom || query.dateTo
      ? { not: null, ...(query.dateFrom ? { gte: query.dateFrom } : {}), ...(query.dateTo ? { lte: query.dateTo } : {}) }
      : undefined;
    const where = {
      profileId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { applicationType: query.type } : {}),
      ...(dateFilter ? { submittedAt: dateFilter } : {}),
      ...(query.q ? { OR: [
        { referenceNumber: { contains: query.q, mode: 'insensitive' as const } },
        { job: { is: { title: { contains: query.q, mode: 'insensitive' as const } } } },
        { job: { is: { employerName: { contains: query.q, mode: 'insensitive' as const } } } },
      ] } : {}),
    };
    const [total, data] = await Promise.all([
      prisma.jobApplication.count({ where }),
      prisma.jobApplication.findMany({
        where,
        select: applicationSelect,
        orderBy: [{ submittedAt: query.sort === 'oldest' ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    res.json({
      data: data.map((application) => ({
        ...application,
        noResponse: isApplicationNoResponse(application.status, application.submittedAt),
      })),
      meta: { total, page: query.page, pageSize: query.pageSize, totalPages: Math.max(1, Math.ceil(total / query.pageSize)) },
    });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.get('/stats', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const grouped = await prisma.jobApplication.groupBy({
      by: ['status'],
      where: { profileId },
      _count: { status: true },
    });
    const stats: Record<string, number> = {};
    for (const status of ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN']) {
      stats[status] = 0;
    }
    let total = 0;
    for (const group of grouped) {
      stats[group.status] = group._count.status;
      total += group._count.status;
    }
    stats.total = total;
    res.json({ data: stats });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.get('/:id', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const id = uuidSchema.parse(req.params.id);
    const application = await prisma.jobApplication.findFirst({
      where: { id, profileId },
      select: {
        ...applicationSelect,
        interviews: {
          select: { id: true, title: true, type: true, startsAt: true, timezone: true, location: true, meetingUrl: true, instructions: true, status: true },
          orderBy: { startsAt: 'asc' },
        },
        reminders: {
          select: { id: true, dueAt: true, note: true, status: true, createdAt: true, updatedAt: true },
          orderBy: { dueAt: 'asc' },
        },
        notes: {
          where: { authorUserId: req.user!.id },
          select: { id: true, content: true, createdAt: true, updatedAt: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    res.json({ data: application });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.post('/direct', async (req, res, next) => {
  try {
    const payload = directSchema.parse(req.body);
    const profileId = await getProfileId(req.user!.id);
    const job = await getEligibleJob(payload.jobId);
    if (!['DIRECT', 'BOTH'].includes(job.applicationMode)) {
      throw new ApiError(409, 'This vacancy does not accept direct applications', 'DIRECT_APPLICATION_UNAVAILABLE');
    }
    if (job.requiresCv && !payload.cvId) throw new ApiError(400, 'A CV is required for this vacancy', 'CV_REQUIRED');
    if (job.requiresApplicationLetter && !payload.applicationLetterId) throw new ApiError(400, 'An application letter is required for this vacancy', 'LETTER_REQUIRED');
    await ensureNoDuplicate(profileId, job.id, 'DIRECT');

    const [cv, letter] = await Promise.all([
      payload.cvId ? prisma.curriculumVitae.findFirst({ where: { id: payload.cvId, profileId }, select: { id: true, content: true, name: true, template: true } }) : null,
      payload.applicationLetterId ? prisma.applicationLetter.findFirst({ where: { id: payload.applicationLetterId, profileId }, select: { id: true, content: true, title: true } }) : null,
    ]);
    if (payload.cvId && !cv) throw new ApiError(404, 'Selected CV was not found', 'CV_NOT_FOUND');
    if (payload.applicationLetterId && !letter) throw new ApiError(404, 'Selected application letter was not found', 'LETTER_NOT_FOUND');

    const supportingIds = [...new Set(payload.supportingDocumentIds)];
    if (supportingIds.length !== payload.supportingDocumentIds.length) throw new ApiError(400, 'Supporting documents must be unique', 'DUPLICATE_SUPPORTING_DOCUMENT');
    if (supportingIds.some((id) => id === cv?.id || id === letter?.id)) throw new ApiError(400, 'A primary application document cannot also be attached as supporting material', 'DUPLICATE_SUPPORTING_DOCUMENT');
    const supportingCvs = await prisma.curriculumVitae.findMany({ where: { id: { in: supportingIds }, profileId }, select: { id: true, content: true, name: true, template: true } });
    const supportingLetters = await prisma.applicationLetter.findMany({ where: { id: { in: supportingIds }, profileId }, select: { id: true, content: true, title: true } });
    if (supportingCvs.length + supportingLetters.length !== supportingIds.length) throw new ApiError(404, 'One or more supporting documents were not found', 'SUPPORTING_DOCUMENT_NOT_FOUND');

    const created = await prisma.$transaction(async (tx) => {
      const application = await tx.jobApplication.create({
        data: {
          referenceNumber: referenceNumber(),
          profileId,
          jobId: job.id,
          applicationType: 'DIRECT',
          submissionMethod: 'IN_APP',
          status: 'SUBMITTED',
          coverMessage: payload.coverMessage ?? null,
          submittedAt: new Date(),
          consentAcceptedAt: new Date(),
          consentVersion: 'direct-application-v1',
          documents: {
            create: [
              ...(cv ? [{ documentType: 'CV' as const, sourceDocumentId: cv.id, snapshot: { name: cv.name, template: cv.template, content: cv.content } }] : []),
              ...(letter ? [{ documentType: 'APPLICATION_LETTER' as const, sourceDocumentId: letter.id, snapshot: { title: letter.title, content: letter.content } }] : []),
              ...supportingCvs.map((item) => ({ documentType: 'SUPPORTING' as const, sourceDocumentId: item.id, snapshot: { kind: 'CV', name: item.name, template: item.template, content: item.content } })),
              ...supportingLetters.map((item) => ({ documentType: 'SUPPORTING' as const, sourceDocumentId: item.id, snapshot: { kind: 'APPLICATION_LETTER', title: item.title, content: item.content } })),
            ],
          },
          statusHistory: { create: { newStatus: 'SUBMITTED', explanation: 'Candidate submitted a direct application.', actorUserId: req.user!.id } },
        },
        select: applicationSelect,
      });
      await tx.applicationNotificationOutbox.create({
        data: {
          recipientUserId: req.user!.id,
          applicationId: application.id,
          type: 'APPLICATION_SUBMITTED',
          title: 'Application submitted',
          body: `Your application for ${job.title} was submitted successfully.`,
          href: `/career/applications/${application.id}`,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
          dedupeKey: `application:${application.id}:submitted`,
        },
      });
      return application;
    });
    res.status(201).json({ data: created });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.post('/external', async (req, res, next) => {
  try {
    const payload = externalSchema.parse(req.body);
    const profileId = await getProfileId(req.user!.id);
    const job = await getEligibleJob(payload.jobId);
    if (!['EXTERNAL', 'BOTH'].includes(job.applicationMode)) {
      throw new ApiError(409, 'This vacancy is configured for direct applications only', 'EXTERNAL_APPLICATION_UNAVAILABLE');
    }
    if (!job.applyUrl && !job.applicationEmail) throw new ApiError(409, 'This vacancy has no verified external application destination', 'APPLICATION_DESTINATION_MISSING');
    await ensureNoDuplicate(profileId, job.id, 'EXTERNAL');

    const created = await prisma.$transaction(async (tx) => {
      const application = await tx.jobApplication.create({
        data: {
          referenceNumber: referenceNumber(),
          profileId,
          jobId: job.id,
          applicationType: 'EXTERNAL',
          submissionMethod: payload.method,
          status: 'SUBMITTED',
          coverMessage: payload.coverMessage ?? null,
          externalDestination: job.applyUrl ?? job.applicationEmail,
          externalSubmittedAt: payload.submittedAt,
          submittedAt: new Date(),
          statusHistory: { create: { newStatus: 'SUBMITTED', explanation: 'Candidate confirmed an external application was submitted.', actorUserId: req.user!.id } },
        },
        select: applicationSelect,
      });
      await tx.applicationNotificationOutbox.create({
        data: {
          recipientUserId: req.user!.id,
          applicationId: application.id,
          type: 'APPLICATION_SUBMITTED',
          title: 'Application recorded',
          body: `Your external application for ${job.title} was added to your tracker.`,
          href: `/career/applications/${application.id}`,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
          dedupeKey: `application:${application.id}:submitted`,
        },
      });
      return application;
    });
    res.status(201).json({ data: created });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.patch('/:id/external-status', async (req, res, next) => {
  try {
    const payload = externalStatusSchema.parse(req.body);
    const profileId = await getProfileId(req.user!.id);
    const id = uuidSchema.parse(req.params.id);
    const application = await prisma.jobApplication.findFirst({ where: { id, profileId, applicationType: 'EXTERNAL' }, select: { id: true, status: true, profile: { select: { userId: true } }, job: { select: { title: true } } } });
    if (!application) throw new ApiError(404, 'External application not found', 'NOT_FOUND');
    if (!canCandidateUpdateExternalStatus(application.status, payload.status)) {
      throw new ApiError(409, 'External tracking status cannot move backward or change from a terminal state', 'INVALID_STATUS_TRANSITION');
    }
    if (application.status === payload.status) throw new ApiError(409, 'External application already has that tracking status', 'NO_STATUS_CHANGE');
    const updated = await prisma.$transaction(async (tx) => {
      await tx.applicationStatusHistory.create({ data: { applicationId: id, previousStatus: application.status, newStatus: payload.status, explanation: payload.explanation ?? null, actorUserId: req.user!.id } });
      const updated = await tx.jobApplication.update({ where: { id }, data: { status: payload.status, ...(payload.status === 'WITHDRAWN' ? { withdrawnAt: new Date() } : {}) }, select: applicationSelect });
      if (payload.status === 'WITHDRAWN') {
        await tx.applicationNotificationOutbox.create({
          data: {
            recipientUserId: application.profile.userId,
            applicationId: id,
            type: 'APPLICATION_WITHDRAWN',
            title: 'Application withdrawn',
            body: `Your external application for ${application.job.title} was marked as withdrawn.`,
            href: `/career/applications/${id}`,
            emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
            emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
            dedupeKey: `application:${id}:withdrawn`,
          },
        });
      }
      return updated;
    });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.post('/:id/withdraw', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const id = uuidSchema.parse(req.params.id);
    const application = await prisma.jobApplication.findFirst({ where: { id, profileId }, select: { id: true, status: true, profile: { select: { userId: true } }, job: { select: { title: true } } } });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    if (!activeStatuses.includes(application.status)) throw new ApiError(409, 'This application cannot be withdrawn', 'INVALID_STATUS_TRANSITION');
    const updated = await prisma.$transaction(async (tx) => {
      await tx.applicationStatusHistory.create({ data: { applicationId: id, previousStatus: application.status, newStatus: 'WITHDRAWN', explanation: 'Candidate withdrew the application.', actorUserId: req.user!.id } });
      const updated = await tx.jobApplication.update({ where: { id }, data: { status: 'WITHDRAWN', withdrawnAt: new Date() }, select: applicationSelect });
      await tx.applicationNotificationOutbox.create({
        data: {
          recipientUserId: application.profile.userId,
          applicationId: id,
          type: 'APPLICATION_WITHDRAWN',
          title: 'Application withdrawn',
          body: `Your application for ${application.job.title} was withdrawn.`,
          href: `/career/applications/${id}`,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
          dedupeKey: `application:${id}:withdrawn`,
        },
      });
      return updated;
    });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.post('/:id/notes', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const id = uuidSchema.parse(req.params.id);
    const payload = candidateNoteSchema.parse(req.body);
    const application = await prisma.jobApplication.findFirst({ where: { id, profileId }, select: { id: true } });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    const note = await prisma.applicationNote.create({ data: { applicationId: id, authorUserId: req.user!.id, content: payload.content, isPrivate: true } });
    res.status(201).json({ data: { id: note.id, content: note.content, createdAt: note.createdAt, updatedAt: note.updatedAt } });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.post('/:id/reminders', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const id = uuidSchema.parse(req.params.id);
    const payload = reminderSchema.parse(req.body);
    const application = await prisma.jobApplication.findFirst({ where: { id, profileId }, select: { id: true, profile: { select: { userId: true } }, job: { select: { title: true } } } });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    const reminder = await prisma.$transaction(async (tx) => {
      const created = await tx.applicationReminder.create({ data: { applicationId: id, dueAt: payload.dueAt, note: payload.note } });
      await tx.applicationNotificationOutbox.create({
        data: {
          recipientUserId: application.profile.userId,
          applicationId: id,
          reminderId: created.id,
          type: 'REMINDER_DUE',
          title: 'Application follow-up reminder',
          body: `${application.job.title}: ${created.note}`,
          href: `/career/applications/${id}`,
          availableAt: created.dueAt,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? created.dueAt : null,
          dedupeKey: `reminder:${created.id}:due`,
        },
      });
      return created;
    });
    res.status(201).json({ data: reminder });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.patch('/:id/reminders/:reminderId', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const id = uuidSchema.parse(req.params.id);
    const reminderId = uuidSchema.parse(req.params.reminderId);
    const payload = reminderStatusSchema.parse(req.body);
    const application = await prisma.jobApplication.findFirst({ where: { id, profileId }, select: { id: true } });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    const reminder = await prisma.applicationReminder.findFirst({ where: { id: reminderId, applicationId: id }, select: { id: true, status: true } });
    if (!reminder) throw new ApiError(404, 'Reminder not found', 'NOT_FOUND');
    if (reminder.status !== 'PENDING') throw new ApiError(409, 'Only pending reminders can be updated', 'INVALID_REMINDER_STATUS');
    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.applicationReminder.update({ where: { id: reminderId }, data: { status: payload.status } });
      await tx.applicationNotificationOutbox.updateMany({
        where: { reminderId, status: 'PENDING' },
        data: { status: 'CANCELLED', processedAt: new Date(), lastError: 'Reminder completed or cancelled before delivery.' },
      });
      await tx.applicationNotificationOutbox.updateMany({
        where: { reminderId, emailStatus: { in: ['PENDING', 'PROCESSING'] } },
        data: { emailStatus: 'CANCELLED', emailAvailableAt: null, emailLockedAt: null, emailLastError: 'Reminder completed or cancelled before email delivery.' },
      });
      return changed;
    });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

applicationsRouter.patch('/:id/interviews/:interviewId/confirm', async (req, res, next) => {
  try {
    const profileId = await getProfileId(req.user!.id);
    const id = uuidSchema.parse(req.params.id);
    const interviewId = uuidSchema.parse(req.params.interviewId);
    const application = await prisma.jobApplication.findFirst({ where: { id, profileId }, select: { id: true } });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    const interview = await prisma.interview.findFirst({ where: { id: interviewId, applicationId: id }, select: { id: true, status: true } });
    if (!interview) throw new ApiError(404, 'Interview not found', 'NOT_FOUND');
    if (!['SCHEDULED', 'RESCHEDULED'].includes(interview.status)) {
      throw new ApiError(409, 'This interview cannot be confirmed in its current state', 'INVALID_INTERVIEW_STATUS');
    }
    const updated = await prisma.interview.update({ where: { id: interviewId }, data: { status: 'CONFIRMED' } });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});
