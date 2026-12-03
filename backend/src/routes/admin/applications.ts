import { createHash } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';
import { canTransitionApplicationStatus } from '../../services/applicationWorkflow.js';

export const adminApplicationsRouter = Router();

const statusValues = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'] as const;
const typeValues = ['DIRECT', 'EXTERNAL'] as const;

const listSchema = z.object({
  status: z.enum(statusValues).optional(),
  type: z.enum(typeValues).optional(),
  jobId: z.uuid().optional(),
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

const statusSchema = z.object({
  status: z.enum(statusValues),
  explanation: z.string().trim().max(2000).nullish(),
});

const interviewCreateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  type: z.enum(['PHONE', 'VIDEO', 'IN_PERSON', 'PANEL', 'OTHER']).default('OTHER'),
  startsAt: z.coerce.date(),
  timezone: z.string().trim().min(1).max(100).default('Africa/Addis_Ababa'),
  location: z.string().trim().max(500).nullish(),
  meetingUrl: z.url().max(2000).nullish().refine((value) => !value || ['http:', 'https:'].includes(new URL(value).protocol), 'Meeting URL must use HTTP or HTTPS'),
  instructions: z.string().max(4000).nullish(),
});

const interviewUpdateSchema = interviewCreateSchema.partial().extend({
  status: z.enum(['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'RESCHEDULED']).optional(),
  feedback: z.string().max(4000).nullish(),
  outcome: z.string().max(2000).nullish(),
});

const noteSchema = z.object({ content: z.string().trim().min(1).max(4000) });

const listSelect = {
  id: true,
  referenceNumber: true,
  applicationType: true,
  submissionMethod: true,
  status: true,
  submittedAt: true,
  externalSubmittedAt: true,
  createdAt: true,
  updatedAt: true,
  job: { select: { id: true, slug: true, title: true, employerName: true } },
  profile: { select: { id: true, user: { select: { id: true, name: true, email: true } } } },
} as const;

adminApplicationsRouter.get('/', async (req, res, next) => {
  try {
    const query = listSchema.parse(req.query);
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { applicationType: query.type } : {}),
      ...(query.jobId ? { jobId: query.jobId } : {}),
      ...(query.q ? {
        OR: [
          { referenceNumber: { contains: query.q, mode: 'insensitive' as const } },
          { job: { title: { contains: query.q, mode: 'insensitive' as const } } },
          { profile: { user: { email: { contains: query.q, mode: 'insensitive' as const } } } },
        ],
      } : {}),
    };
    const [total, data] = await Promise.all([
      prisma.jobApplication.count({ where }),
      prisma.jobApplication.findMany({
        where,
        select: listSelect,
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    res.json({ data, meta: { total, page: query.page, pageSize: query.pageSize, totalPages: Math.max(1, Math.ceil(total / query.pageSize)) } });
  } catch (error) {
    next(error);
  }
});

adminApplicationsRouter.get('/:id', async (req, res, next) => {
  try {
    const id = z.uuid().parse(req.params.id);
    const application = await prisma.jobApplication.findUnique({
      where: { id },
      include: {
        job: { select: { id: true, slug: true, title: true, employerName: true, applicationMode: true, applicationInstructions: true } },
        profile: { select: { id: true, user: { select: { id: true, name: true, email: true } } } },
        documents: { orderBy: { createdAt: 'asc' } },
        statusHistory: { include: { actor: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'asc' } },
        interviews: { orderBy: { startsAt: 'asc' } },
        notes: { where: { author: { role: { in: ['ADMIN', 'EDITOR'] } } }, include: { author: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    res.json({ data: application });
  } catch (error) {
    next(error);
  }
});

adminApplicationsRouter.patch('/:id/status', async (req, res, next) => {
  try {
    const id = z.uuid().parse(req.params.id);
    const payload = statusSchema.parse(req.body);
    const existing = await prisma.jobApplication.findUnique({ where: { id }, select: { id: true, status: true, referenceNumber: true, profile: { select: { userId: true } } } });
    if (!existing) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    if (existing.status === payload.status) throw new ApiError(409, 'Application already has that status', 'NO_STATUS_CHANGE');
    if (!canTransitionApplicationStatus(existing.status, payload.status)) {
      throw new ApiError(409, `Cannot move an application from ${existing.status} to ${payload.status}`, 'INVALID_STATUS_TRANSITION');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const history = await tx.applicationStatusHistory.create({
        data: {
          applicationId: id,
          previousStatus: existing.status,
          newStatus: payload.status,
          explanation: payload.explanation ?? null,
          actorUserId: req.user!.id,
        },
      });
      const updated = await tx.jobApplication.update({ where: { id }, data: { status: payload.status, ...(payload.status === 'WITHDRAWN' ? { withdrawnAt: new Date() } : {}) }, select: listSelect });
      await tx.applicationNotificationOutbox.create({
        data: {
          recipientUserId: existing.profile.userId,
          applicationId: id,
          type: 'APPLICATION_STATUS_CHANGED',
          title: 'Application status updated',
          body: `Your application ${existing.referenceNumber} is now ${payload.status.replaceAll('_', ' ').toLowerCase()}.`,
          href: `/career/applications/${id}`,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
          dedupeKey: `application:${id}:status:${history.id}`,
        },
      });
      return updated;
    });
    await writeAuditLog({ req, action: 'application.status_updated', entityType: 'job_application', entityId: id, safeMetadata: { referenceNumber: existing.referenceNumber, previousStatus: existing.status, newStatus: payload.status } });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

adminApplicationsRouter.post('/:id/interviews', async (req, res, next) => {
  try {
    const applicationId = z.uuid().parse(req.params.id);
    const payload = interviewCreateSchema.parse(req.body);
    const application = await prisma.jobApplication.findUnique({ where: { id: applicationId }, select: { id: true, status: true, referenceNumber: true, profile: { select: { userId: true } }, job: { select: { title: true } } } });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    if (['HIRED', 'REJECTED', 'WITHDRAWN'].includes(application.status)) {
      throw new ApiError(409, 'An interview cannot be scheduled for a closed application', 'INVALID_STATUS_TRANSITION');
    }

    const interview = await prisma.$transaction(async (tx) => {
      const created = await tx.interview.create({ data: { ...payload, applicationId, createdByUserId: req.user!.id } });
      if (application.status !== 'INTERVIEW_SCHEDULED') {
        await tx.applicationStatusHistory.create({ data: { applicationId, previousStatus: application.status, newStatus: 'INTERVIEW_SCHEDULED', explanation: 'Interview scheduled.' , actorUserId: req.user!.id } });
        await tx.jobApplication.update({ where: { id: applicationId }, data: { status: 'INTERVIEW_SCHEDULED' } });
      }
      await tx.applicationNotificationOutbox.create({
        data: {
          recipientUserId: application.profile.userId,
          applicationId,
          type: 'INTERVIEW_SCHEDULED',
          title: 'Interview scheduled',
          body: `${application.job.title}: ${created.title} is scheduled for ${created.startsAt.toISOString()} (${created.timezone}).`,
          href: `/career/applications/${applicationId}`,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
          dedupeKey: `interview:${created.id}:scheduled`,
        },
      });
      return created;
    });
    await writeAuditLog({ req, action: 'application.interview_scheduled', entityType: 'job_application', entityId: applicationId, safeMetadata: { referenceNumber: application.referenceNumber, interviewId: interview.id } });
    res.status(201).json({ data: interview });
  } catch (error) {
    next(error);
  }
});

adminApplicationsRouter.patch('/:id/interviews/:interviewId', async (req, res, next) => {
  try {
    const applicationId = z.uuid().parse(req.params.id);
    const interviewId = z.uuid().parse(req.params.interviewId);
    const payload = interviewUpdateSchema.parse(req.body);
    if (Object.keys(payload).length === 0) throw new ApiError(400, 'Provide at least one interview field to update', 'EMPTY_UPDATE');
    const existing = await prisma.interview.findFirst({
      where: { id: interviewId, applicationId },
      select: {
        id: true, title: true, type: true, startsAt: true, timezone: true, location: true,
        meetingUrl: true, instructions: true, status: true, feedback: true, outcome: true,
        application: { select: { profile: { select: { userId: true } }, job: { select: { title: true } } } },
      },
    });
    if (!existing) throw new ApiError(404, 'Interview not found', 'NOT_FOUND');
    const editableFields = ['title', 'type', 'startsAt', 'timezone', 'location', 'meetingUrl', 'instructions', 'status', 'feedback', 'outcome'] as const;
    const changedFields = editableFields.filter((field) => payload[field] !== undefined &&
      (payload[field] instanceof Date ? payload[field]?.getTime() : payload[field]) !==
      (existing[field] instanceof Date ? existing[field]?.getTime() : existing[field]));
    if (changedFields.length === 0) throw new ApiError(409, 'Interview already has these details', 'NO_INTERVIEW_CHANGE');
    const transition = Object.fromEntries(changedFields.map((field) => [field, [existing[field], payload[field]]]));
    const transitionHash = createHash('sha256').update(JSON.stringify(transition)).digest('hex');
    const updated = await prisma.$transaction(async (tx) => {
      const interview = await tx.interview.update({ where: { id: interviewId }, data: payload });
      await tx.applicationNotificationOutbox.upsert({
        where: { dedupeKey: `interview:${interview.id}:updated:${transitionHash}` },
        update: {},
        create: {
          recipientUserId: existing.application.profile.userId,
          applicationId,
          type: 'INTERVIEW_UPDATED',
          title: 'Interview details updated',
          body: `${existing.application.job.title}: ${interview.title} is scheduled for ${interview.startsAt.toISOString()} (${interview.timezone}).`,
          href: `/career/applications/${applicationId}`,
          emailStatus: env.EMAIL_ENABLED ? 'PENDING' : 'SKIPPED',
          emailAvailableAt: env.EMAIL_ENABLED ? new Date() : null,
          dedupeKey: `interview:${interview.id}:updated:${transitionHash}`,
        },
      });
      return interview;
    });
    await writeAuditLog({ req, action: 'application.interview_updated', entityType: 'job_application', entityId: applicationId, safeMetadata: { interviewId } });
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

adminApplicationsRouter.post('/:id/notes', async (req, res, next) => {
  try {
    const applicationId = z.uuid().parse(req.params.id);
    const payload = noteSchema.parse(req.body);
    const application = await prisma.jobApplication.findUnique({ where: { id: applicationId }, select: { id: true, referenceNumber: true } });
    if (!application) throw new ApiError(404, 'Application not found', 'NOT_FOUND');
    const note = await prisma.applicationNote.create({ data: { applicationId, authorUserId: req.user!.id, content: payload.content, isPrivate: true } });
    await writeAuditLog({ req, action: 'application.note_added', entityType: 'job_application', entityId: applicationId, safeMetadata: { referenceNumber: application.referenceNumber, noteId: note.id } });
    res.status(201).json({ data: note });
  } catch (error) {
    next(error);
  }
});
