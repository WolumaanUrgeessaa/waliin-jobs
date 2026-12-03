import { Router } from 'express';
import { z } from 'zod';
import type { Prisma, EmploymentVerificationStatus } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminEmploymentOutcomesRouter = Router();

adminEmploymentOutcomesRouter.get('/', async (req, res, next) => {
  try {
    const query = z.object({ status: z.enum(['SELF_REPORTED', 'PENDING_ADMIN_REVIEW', 'EMPLOYER_CONFIRMED', 'EVIDENCE_VERIFIED', 'REJECTED', 'DISPUTED']).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) }).parse(req.query);
    const where: Prisma.EmploymentOutcomeWhereInput = query.status
      ? { verificationStatus: query.status }
      : { verificationStatus: { in: ['SELF_REPORTED', 'PENDING_ADMIN_REVIEW', 'DISPUTED'] as EmploymentVerificationStatus[] } };
    const [data, total] = await Promise.all([
      prisma.employmentOutcome.findMany({ where, orderBy: { createdAt: 'asc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize, include: { profile: { select: { user: { select: { id: true, name: true, email: true } } } }, application: { select: { referenceNumber: true, applicationType: true, status: true } }, events: { orderBy: { createdAt: 'desc' }, include: { actor: { select: { name: true, email: true } } } } } }),
      prisma.employmentOutcome.count({ where }),
    ]);
    res.json({ data, pagination: { page: query.page, pageSize: query.pageSize, total } });
  } catch (error) { next(error); }
});

adminEmploymentOutcomesRouter.post('/:id/decision', async (req, res, next) => {
  try {
    const id = z.uuid().parse(req.params.id);
    const body = z.object({ action: z.enum(['CONFIRM', 'VERIFY_EVIDENCE', 'REJECT', 'DISPUTE', 'REQUEST_INFORMATION']), reason: z.string().trim().min(1).max(1000) }).parse(req.body);
    const actorId = req.user?.id;
    if (!actorId) throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    const existing = await prisma.employmentOutcome.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'Employment report not found', 'NOT_FOUND');
    if (['EMPLOYER_CONFIRMED', 'EVIDENCE_VERIFIED'].includes(existing.verificationStatus)) throw new ApiError(409, 'Verified reports are locked', 'OUTCOME_ALREADY_VERIFIED');
    if (body.action === 'VERIFY_EVIDENCE' && !existing.evidenceStorageKey) throw new ApiError(409, 'No private evidence is attached to this report', 'EVIDENCE_REQUIRED');
    const nextStatus = body.action === 'CONFIRM' ? 'EMPLOYER_CONFIRMED' : body.action === 'VERIFY_EVIDENCE' ? 'EVIDENCE_VERIFIED' : body.action === 'REJECT' ? 'REJECTED' : body.action === 'DISPUTE' ? 'DISPUTED' : existing.verificationStatus;
    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.employmentOutcome.update({ where: { id }, data: { verificationStatus: nextStatus, decisionReason: body.reason, reviewedByUserId: actorId, reviewedAt: new Date() } });
      await tx.employmentOutcomeEvent.create({ data: { outcomeId: id, actorUserId: actorId, fromStatus: existing.verificationStatus, toStatus: nextStatus, action: body.action, reason: body.reason } });
      return result;
    });
    await writeAuditLog({ req, action: `employment_outcome.${body.action.toLowerCase()}`, entityType: 'employment_outcome', entityId: id, safeMetadata: { userId: req.user?.id, attribution: existing.attribution, reason: body.reason } });
    res.json({ data: updated });
  } catch (error) { next(error); }
});
