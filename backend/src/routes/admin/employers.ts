import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/prisma.js';
import { ApiError } from '../../middleware/errorHandler.js';
import {
  buildEmployerInvitationUrl,
  createEmployerInvitationToken,
  EMPLOYER_INVITATION_TTL_MS,
  hashEmployerInvitationToken,
} from '../../services/employerInvitations.js';
import { writeAuditLog } from '../../utils/audit.js';

export const adminEmployersRouter = Router();

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(200),
  ownerEmail: z.email().max(254),
});

const createInvitationSchema = z.object({
  email: z.email().max(254),
  role: z.enum(['OWNER', 'RECRUITER']),
});

const updateOrganizationSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

const updateMembershipSchema = z.object({
  role: z.enum(['OWNER', 'RECRUITER']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']).optional(),
}).refine((value) => Object.keys(value).length > 0);

const uuidSchema = z.uuid();

async function createInvitation(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    email: string;
    role: 'OWNER' | 'RECRUITER';
    invitedByUserId: string;
    tokenHash: string;
    expiresAt: Date;
  },
) {
  const organization = await tx.employerOrganization.findUnique({
    where: { id: input.organizationId },
    select: { id: true, status: true },
  });
  if (!organization) throw new ApiError(404, 'Employer organization not found', 'ORGANIZATION_NOT_FOUND');
  if (organization.status !== 'ACTIVE') {
    throw new ApiError(409, 'Suspended organizations cannot receive invitations', 'ORGANIZATION_SUSPENDED');
  }

  const existingUser = await tx.user.findUnique({
    where: { email: input.email },
    select: { id: true, role: true, isActive: true },
  });
  if (existingUser && existingUser.role !== 'EMPLOYER') {
    throw new ApiError(409, 'This email belongs to a non-employer account', 'INVITATION_ACCOUNT_ROLE_CONFLICT');
  }
  if (existingUser && !existingUser.isActive) {
    throw new ApiError(409, 'This employer account is inactive', 'INVITATION_ACCOUNT_INACTIVE');
  }
  if (existingUser) {
    const membership = await tx.employerMembership.findUnique({
      where: { organizationId_userId: { organizationId: input.organizationId, userId: existingUser.id } },
      select: { status: true },
    });
    if (membership?.status === 'ACTIVE') {
      throw new ApiError(409, 'This user is already an active member of the organization', 'MEMBERSHIP_ALREADY_ACTIVE');
    }
  }

  const now = new Date();
  await tx.employerInvitation.updateMany({
    where: {
      organizationId: input.organizationId,
      email: input.email,
      acceptedAt: null,
      revokedAt: null,
    },
    data: { revokedAt: now },
  });

  return tx.employerInvitation.create({
    data: {
      organizationId: input.organizationId,
      email: input.email,
      role: input.role,
      tokenHash: input.tokenHash,
      invitedByUserId: input.invitedByUserId,
      expiresAt: input.expiresAt,
    },
    select: { id: true, organizationId: true, email: true, role: true, expiresAt: true, createdAt: true },
  });
}

function invitationPayload(invitation: { id: string; email: string; role: string; expiresAt: Date }, token: string) {
  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    inviteUrl: buildEmployerInvitationUrl(env.WEB_BASE_URL, token),
  };
}

adminEmployersRouter.get('/', async (_req, res, next) => {
  try {
    const now = new Date();
    const data = await prisma.employerOrganization.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        members: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            role: true,
            status: true,
            createdAt: true,
            user: { select: { id: true, name: true, email: true, isActive: true } },
          },
        },
        invitations: {
          where: { acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
          orderBy: { createdAt: 'desc' },
          select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
        },
      },
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

adminEmployersRouter.post('/', async (req, res, next) => {
  try {
    const body = createOrganizationSchema.parse(req.body);
    const email = body.ownerEmail.trim().toLowerCase();
    const token = createEmployerInvitationToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + EMPLOYER_INVITATION_TTL_MS);

    const result = await prisma.$transaction(async (tx) => {
      const organization = await tx.employerOrganization.create({
        data: { name: body.name, status: 'ACTIVE', createdByUserId: req.user!.id },
        select: { id: true, name: true, status: true, createdAt: true },
      });
      const invitation = await createInvitation(tx, {
        organizationId: organization.id,
        email,
        role: 'OWNER',
        invitedByUserId: req.user!.id,
        tokenHash: hashEmployerInvitationToken(token),
        expiresAt,
      });
      return { organization, invitation };
    });

    await writeAuditLog({
      req,
      action: 'employer.organization.created',
      entityType: 'employer_organization',
      entityId: result.organization.id,
      safeMetadata: { name: result.organization.name, ownerInvitationEmail: email },
    });
    res.status(201).json({
      data: {
        organization: result.organization,
        invitation: invitationPayload(result.invitation, token),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminEmployersRouter.post('/:organizationId/invitations', async (req, res, next) => {
  try {
    const organizationId = uuidSchema.parse(req.params.organizationId);
    const body = createInvitationSchema.parse(req.body);
    const email = body.email.trim().toLowerCase();
    const token = createEmployerInvitationToken();
    const expiresAt = new Date(Date.now() + EMPLOYER_INVITATION_TTL_MS);
    const invitation = await prisma.$transaction((tx) => createInvitation(tx, {
      organizationId,
      email,
      role: body.role,
      invitedByUserId: req.user!.id,
      tokenHash: hashEmployerInvitationToken(token),
      expiresAt,
    }));

    await writeAuditLog({
      req,
      action: 'employer.invitation.created',
      entityType: 'employer_invitation',
      entityId: invitation.id,
      safeMetadata: { organizationId, email, role: body.role },
    });
    res.status(201).json({ data: invitationPayload(invitation, token) });
  } catch (err) {
    next(err);
  }
});

adminEmployersRouter.patch('/:organizationId', async (req, res, next) => {
  try {
    const organizationId = uuidSchema.parse(req.params.organizationId);
    const body = updateOrganizationSchema.parse(req.body);
    const exists = await prisma.employerOrganization.findUnique({ where: { id: organizationId }, select: { id: true } });
    if (!exists) throw new ApiError(404, 'Employer organization not found', 'ORGANIZATION_NOT_FOUND');
    const organization = await prisma.employerOrganization.update({
      where: { id: organizationId },
      data: { status: body.status },
      select: { id: true, name: true, status: true, updatedAt: true },
    });
    await writeAuditLog({
      req,
      action: 'employer.organization.status_updated',
      entityType: 'employer_organization',
      entityId: organization.id,
      safeMetadata: { status: organization.status },
    });
    res.json({ data: organization });
  } catch (err) {
    next(err);
  }
});

adminEmployersRouter.patch('/:organizationId/members/:memberId', async (req, res, next) => {
  try {
    const organizationId = uuidSchema.parse(req.params.organizationId);
    const memberId = uuidSchema.parse(req.params.memberId);
    const body = updateMembershipSchema.parse(req.body);
    const member = await prisma.$transaction(async (tx) => {
      const current = await tx.employerMembership.findFirst({ where: { id: memberId, organizationId } });
      if (!current) throw new ApiError(404, 'Organization member not found', 'MEMBERSHIP_NOT_FOUND');
      const nextRole = body.role ?? current.role;
      const nextStatus = body.status ?? current.status;
      const removingActiveOwner = current.role === 'OWNER'
        && current.status === 'ACTIVE'
        && (nextRole !== 'OWNER' || nextStatus !== 'ACTIVE');
      if (removingActiveOwner) {
        const activeOwners = await tx.employerMembership.count({
          where: { organizationId, role: 'OWNER', status: 'ACTIVE' },
        });
        if (activeOwners <= 1) {
          throw new ApiError(409, 'An organization must retain at least one active owner', 'LAST_ACTIVE_OWNER');
        }
      }
      return tx.employerMembership.update({
        where: { id: memberId },
        data: { role: nextRole, status: nextStatus },
        select: {
          id: true,
          organizationId: true,
          role: true,
          status: true,
          user: { select: { id: true, name: true, email: true, isActive: true } },
        },
      });
    }, { isolationLevel: 'Serializable' });
    await writeAuditLog({
      req,
      action: 'employer.membership.updated',
      entityType: 'employer_membership',
      entityId: member.id,
      safeMetadata: { organizationId, role: member.role, status: member.status },
    });
    res.json({ data: member });
  } catch (err) {
    if ((err as { code?: string } | null)?.code === 'P2034') {
      next(new ApiError(409, 'Membership changed concurrently; reload and try again', 'MEMBERSHIP_CONFLICT'));
      return;
    }
    next(err);
  }
});

adminEmployersRouter.post('/:organizationId/invitations/:invitationId/revoke', async (req, res, next) => {
  try {
    const organizationId = uuidSchema.parse(req.params.organizationId);
    const invitationId = uuidSchema.parse(req.params.invitationId);
    const updated = await prisma.employerInvitation.updateMany({
      where: { id: invitationId, organizationId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (updated.count !== 1) {
      throw new ApiError(404, 'Pending invitation not found', 'INVITATION_NOT_FOUND');
    }
    await writeAuditLog({
      req,
      action: 'employer.invitation.revoked',
      entityType: 'employer_invitation',
      entityId: invitationId,
      safeMetadata: { organizationId },
    });
    res.json({ data: { id: invitationId, revoked: true } });
  } catch (err) {
    next(err);
  }
});
