-- CreateEnum
CREATE TYPE "ApplicationNotificationType" AS ENUM ('APPLICATION_SUBMITTED', 'APPLICATION_STATUS_CHANGED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_UPDATED', 'REMINDER_DUE');

-- CreateEnum
CREATE TYPE "ApplicationNotificationOutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'DELIVERED', 'FAILED', 'CANCELLED');

-- CreateTable
CREATE TABLE "ApplicationNotificationOutbox" (
    "id" UUID NOT NULL,
    "recipientUserId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "reminderId" UUID,
    "type" "ApplicationNotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "payload" JSONB,
    "status" "ApplicationNotificationOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicationNotificationOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicationNotification" (
    "id" UUID NOT NULL,
    "recipientUserId" UUID NOT NULL,
    "outboxId" UUID NOT NULL,
    "type" "ApplicationNotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "href" TEXT,
    "payload" JSONB,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationNotification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationNotificationOutbox_reminderId_key" ON "ApplicationNotificationOutbox"("reminderId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationNotificationOutbox_dedupeKey_key" ON "ApplicationNotificationOutbox"("dedupeKey");

-- CreateIndex
CREATE INDEX "ApplicationNotificationOutbox_status_availableAt_createdAt_idx" ON "ApplicationNotificationOutbox"("status", "availableAt", "createdAt");

-- CreateIndex
CREATE INDEX "ApplicationNotificationOutbox_recipientUserId_createdAt_idx" ON "ApplicationNotificationOutbox"("recipientUserId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ApplicationNotification_outboxId_key" ON "ApplicationNotification"("outboxId");

-- CreateIndex
CREATE INDEX "ApplicationNotification_recipientUserId_readAt_createdAt_idx" ON "ApplicationNotification"("recipientUserId", "readAt", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "ApplicationNotificationOutbox" ADD CONSTRAINT "ApplicationNotificationOutbox_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationNotificationOutbox" ADD CONSTRAINT "ApplicationNotificationOutbox_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationNotificationOutbox" ADD CONSTRAINT "ApplicationNotificationOutbox_reminderId_fkey" FOREIGN KEY ("reminderId") REFERENCES "ApplicationReminder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationNotification" ADD CONSTRAINT "ApplicationNotification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicationNotification" ADD CONSTRAINT "ApplicationNotification_outboxId_fkey" FOREIGN KEY ("outboxId") REFERENCES "ApplicationNotificationOutbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;
