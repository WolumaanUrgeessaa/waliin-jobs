-- Preserve direct-submission consent as an auditable, append-only application attribute.
ALTER TABLE "JobApplication"
  ADD COLUMN "consentAcceptedAt" TIMESTAMP(3),
  ADD COLUMN "consentVersion" TEXT;

-- Notify candidates when they withdraw and before scheduled interviews.
ALTER TYPE "ApplicationNotificationType" ADD VALUE 'APPLICATION_WITHDRAWN';
ALTER TYPE "ApplicationNotificationType" ADD VALUE 'UPCOMING_INTERVIEW';
