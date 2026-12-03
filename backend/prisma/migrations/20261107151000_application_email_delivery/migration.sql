-- Email has an independent lifecycle from the existing in-app outbox delivery.
CREATE TYPE "ApplicationNotificationEmailStatus" AS ENUM ('SKIPPED', 'PENDING', 'PROCESSING', 'SENT', 'FAILED', 'CANCELLED');

ALTER TABLE "ApplicationNotificationOutbox"
  ADD COLUMN "emailStatus" "ApplicationNotificationEmailStatus" NOT NULL DEFAULT 'SKIPPED',
  ADD COLUMN "emailAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "emailAvailableAt" TIMESTAMP(3),
  ADD COLUMN "emailLockedAt" TIMESTAMP(3),
  ADD COLUMN "emailFirstAttemptAt" TIMESTAMP(3),
  ADD COLUMN "emailSentAt" TIMESTAMP(3),
  ADD COLUMN "emailLastError" TEXT;

CREATE INDEX "ApplicationNotificationOutbox_emailStatus_emailAvailableAt_idx"
  ON "ApplicationNotificationOutbox"("emailStatus", "emailAvailableAt");
