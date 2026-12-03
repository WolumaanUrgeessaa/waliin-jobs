import { createHash, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { ApiError } from '../middleware/errorHandler.js';
import { formatEmailFrom, sendResendEmail } from './resendEmail.js';
import { getSettings, type EmailSettings } from './settings.js';

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function issueEmailVerificationToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.emailVerificationToken.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: now },
    });
    await tx.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: tokenHash(token),
        expiresAt: new Date(now.getTime() + TOKEN_TTL_MS),
      },
    });
  });
  return token;
}

export async function sendEmailVerification(emailAddress: string, userId: string, token: string): Promise<void> {
  const emailSettings = await getSettings('email') as EmailSettings;
  const verificationUrl = new URL('/career/verify-email', env.WEB_BASE_URL);
  verificationUrl.searchParams.set('token', token);
  await sendResendEmail({
    to: emailAddress,
    subject: 'Verify your Waliin Jobs email address',
    text: `Use this secure link within two hours to verify your email address:\n\n${verificationUrl.toString()}\n\nIf you did not create this account, you can ignore this email.`,
    idempotencyKey: `account-verification/${userId}/${tokenHash(token)}`,
    from: formatEmailFrom(emailSettings.senderName, emailSettings.senderEmail),
  });
}

export async function verifyEmailToken(token: string): Promise<{ awaitingApproval: boolean }> {
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    throw new ApiError(400, 'Verification link is invalid or expired', 'VERIFICATION_INVALID');
  }

  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: tokenHash(token) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      consumedAt: true,
      user: { select: { isActive: true, emailVerificationRequired: true } },
    },
  });
  const now = new Date();
  if (!record || record.consumedAt || record.expiresAt <= now || !record.user.emailVerificationRequired) {
    throw new ApiError(400, 'Verification link is invalid or expired', 'VERIFICATION_INVALID');
  }

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.emailVerificationToken.updateMany({
      where: { id: record.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      throw new ApiError(400, 'Verification link is invalid or expired', 'VERIFICATION_INVALID');
    }
    await tx.user.update({
      where: { id: record.userId },
      data: { emailVerifiedAt: now },
    });
  });

  return { awaitingApproval: !record.user.isActive };
}
