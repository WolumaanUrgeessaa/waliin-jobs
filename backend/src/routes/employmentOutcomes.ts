import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';

export const employmentOutcomesRouter = Router();

const outcomeFields = z.object({
  employerName: z.string().trim().min(1).max(200),
  jobTitle: z.string().trim().min(1).max(200),
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'SELF_EMPLOYED', 'OTHER']),
  startedAt: z.coerce.date(),
  endedAt: z.coerce.date().optional().nullable(),
  jobId: z.uuid().optional().nullable(),
  applicationId: z.uuid().optional().nullable(),
  discoverySource: z.string().trim().min(1).max(300),
  privateNotes: z.string().max(4000).optional().nullable(),
});
const outcomeSchema = outcomeFields.refine((data) => !data.endedAt || data.endedAt >= data.startedAt, { path: ['endedAt'], message: 'End date must be on or after the start date' });
const outcomeUpdateSchema = outcomeFields.partial();

async function candidateProfileId(userId: string) {
  const profile = await prisma.candidateProfile.findUnique({ where: { userId }, select: { id: true } });
  if (!profile) throw new ApiError(404, 'Candidate profile not found', 'PROFILE_NOT_FOUND');
  return profile.id;
}

employmentOutcomesRouter.get('/', async (req, res, next) => {
  try {
    const profileId = await candidateProfileId(req.user!.id);
    const data = await prisma.employmentOutcome.findMany({
      where: { profileId }, orderBy: { startedAt: 'desc' },
      include: { job: { select: { id: true, title: true, slug: true } }, application: { select: { id: true, referenceNumber: true, applicationType: true } }, events: { orderBy: { createdAt: 'desc' }, select: { id: true, fromStatus: true, toStatus: true, action: true, reason: true, createdAt: true } } },
    });
    res.json({ data });
  } catch (error) { next(error); }
});

employmentOutcomesRouter.post('/', async (req, res, next) => {
  try {
    const input = outcomeSchema.parse(req.body);
    if (input.startedAt > new Date()) throw new ApiError(400, 'Employment start date cannot be in the future', 'INVALID_START_DATE');
    const profileId = await candidateProfileId(req.user!.id);
    let jobId = input.jobId ?? null;
    let attribution: 'DIRECT_WALIIN_APPLICATION' | 'EXTERNAL_TRACKED_APPLICATION' | 'PLATFORM_ASSISTED_UNTRACKED_APPLICATION' | 'UNKNOWN' = jobId ? 'PLATFORM_ASSISTED_UNTRACKED_APPLICATION' : 'UNKNOWN';
    if (input.applicationId) {
      const application = await prisma.jobApplication.findFirst({ where: { id: input.applicationId, profileId }, select: { id: true, jobId: true, applicationType: true } });
      if (!application) throw new ApiError(404, 'Application not found for this candidate', 'APPLICATION_NOT_FOUND');
      if (jobId && jobId !== application.jobId) throw new ApiError(400, 'Selected job does not match the linked application', 'JOB_APPLICATION_MISMATCH');
      jobId = application.jobId;
      attribution = application.applicationType === 'DIRECT' ? 'DIRECT_WALIIN_APPLICATION' : 'EXTERNAL_TRACKED_APPLICATION';
      const duplicate = await prisma.employmentOutcome.findFirst({ where: { profileId, applicationId: application.id }, select: { id: true } });
      if (duplicate) throw new ApiError(409, 'An employment report is already linked to this application', 'DUPLICATE_OUTCOME');
    } else if (jobId) {
      const job = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true } });
      if (!job) throw new ApiError(404, 'Job not found', 'JOB_NOT_FOUND');
    }
    const duplicateClaim = await prisma.employmentOutcome.findFirst({ where: { profileId, employerName: input.employerName, jobTitle: input.jobTitle, startedAt: input.startedAt }, select: { id: true } });
    if (duplicateClaim) throw new ApiError(409, 'This employment report has already been submitted', 'DUPLICATE_OUTCOME');
    const result = await prisma.$transaction(async (tx) => {
      const outcome = await tx.employmentOutcome.create({ data: { ...input, profileId, jobId, attribution, verificationStatus: 'SELF_REPORTED' } });
      await tx.employmentOutcomeEvent.create({ data: { outcomeId: outcome.id, actorUserId: req.user!.id, toStatus: 'SELF_REPORTED', action: 'REPORTED', reason: 'Candidate submitted an employment self-report.' } });
      return outcome;
    });
    res.status(201).json({ data: result });
  } catch (error) { next(error); }
});

employmentOutcomesRouter.patch('/:id', async (req, res, next) => {
  try {
    const id = z.uuid().parse(req.params.id);
    const input = outcomeUpdateSchema.parse(req.body);
    if (Object.keys(input).length === 0) throw new ApiError(400, 'Provide fields to update', 'EMPTY_UPDATE');
    const profileId = await candidateProfileId(req.user!.id);
    const existing = await prisma.employmentOutcome.findFirst({ where: { id, profileId } });
    if (!existing) throw new ApiError(404, 'Employment report not found', 'NOT_FOUND');
    if (existing.verificationStatus !== 'SELF_REPORTED' && existing.verificationStatus !== 'REJECTED') throw new ApiError(409, 'This report cannot be edited while under review or after verification', 'OUTCOME_LOCKED');
    const startedAt = input.startedAt ?? existing.startedAt;
    const endedAt = input.endedAt === undefined ? existing.endedAt : input.endedAt;
    if (startedAt > new Date()) throw new ApiError(400, 'Employment start date cannot be in the future', 'INVALID_START_DATE');
    if (endedAt && endedAt < startedAt) throw new ApiError(400, 'End date must be on or after the start date', 'INVALID_END_DATE');
    const applicationId = input.applicationId === undefined ? existing.applicationId : input.applicationId;
    let jobId = input.jobId === undefined ? existing.jobId : input.jobId;
    let attribution: typeof existing.attribution = existing.attribution;
    if (applicationId) {
      const application = await prisma.jobApplication.findFirst({ where: { id: applicationId, profileId }, select: { id: true, jobId: true, applicationType: true } });
      if (!application) throw new ApiError(404, 'Application not found for this candidate', 'APPLICATION_NOT_FOUND');
      if (input.jobId && input.jobId !== application.jobId) throw new ApiError(400, 'Selected job does not match the linked application', 'JOB_APPLICATION_MISMATCH');
      jobId = application.jobId;
      attribution = application.applicationType === 'DIRECT' ? 'DIRECT_WALIIN_APPLICATION' : 'EXTERNAL_TRACKED_APPLICATION';
      const duplicateApplication = await prisma.employmentOutcome.findFirst({ where: { profileId, applicationId, id: { not: id } }, select: { id: true } });
      if (duplicateApplication) throw new ApiError(409, 'An employment report is already linked to this application', 'DUPLICATE_OUTCOME');
    } else if (jobId) {
      const job = await prisma.job.findUnique({ where: { id: jobId }, select: { id: true } });
      if (!job) throw new ApiError(404, 'Job not found', 'JOB_NOT_FOUND');
      attribution = 'PLATFORM_ASSISTED_UNTRACKED_APPLICATION';
    } else {
      attribution = 'UNKNOWN';
    }
    const employerName = input.employerName ?? existing.employerName;
    const jobTitle = input.jobTitle ?? existing.jobTitle;
    const duplicateClaim = await prisma.employmentOutcome.findFirst({ where: { profileId, employerName, jobTitle, startedAt, id: { not: id } }, select: { id: true } });
    if (duplicateClaim) throw new ApiError(409, 'This employment report has already been submitted', 'DUPLICATE_OUTCOME');
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.employmentOutcome.update({ where: { id }, data: { ...input, applicationId, jobId, attribution, ...(existing.verificationStatus === 'REJECTED' ? { verificationStatus: 'SELF_REPORTED', decisionReason: null, reviewedByUserId: null, reviewedAt: null } : {}) } });
      if (existing.verificationStatus === 'REJECTED') await tx.employmentOutcomeEvent.create({ data: { outcomeId: id, actorUserId: req.user!.id, fromStatus: 'REJECTED', toStatus: 'SELF_REPORTED', action: 'RESUBMITTED', reason: 'Candidate updated and resubmitted the report.' } });
      return updated;
    });
    res.json({ data: result });
  } catch (error) { next(error); }
});
