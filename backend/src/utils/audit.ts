import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';

export function hashIp(ip: string | undefined): string | null {
  if (!ip) return null;
  return createHash('sha256').update(`${env.SESSION_SECRET}:${ip}`).digest('hex').slice(0, 32);
}

export async function writeAuditLog(input: {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  safeMetadata?: Record<string, unknown>;
  req?: Request;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? input.req?.user?.id ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        safeMetadata: (input.safeMetadata as Prisma.InputJsonValue | undefined) ?? undefined,
        ipHash: input.req ? hashIp(input.req.ip) : null,
      },
    });
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? { message: err.message } : err, action: input.action },
      'failed to write audit log',
    );
  }
}
