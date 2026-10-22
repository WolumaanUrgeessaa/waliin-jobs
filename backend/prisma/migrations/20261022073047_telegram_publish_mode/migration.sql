-- CreateEnum
CREATE TYPE "TelegramPublishMode" AS ENUM ('DISABLED', 'MANUAL_APPROVAL', 'AUTOMATIC');

-- DropIndex
DROP INDEX "Job_region_city_idx";

-- DropIndex
DROP INDEX "TelegramPublication_channelId_jobId_key";

-- AlterTable
ALTER TABLE "TelegramChannel" ADD COLUMN     "publishMode" "TelegramPublishMode" NOT NULL DEFAULT 'MANUAL_APPROVAL';

-- AlterTable
ALTER TABLE "TelegramPublication" ADD COLUMN     "chatId" TEXT;

-- CreateIndex
CREATE INDEX "TelegramPublication_channelId_jobId_idx" ON "TelegramPublication"("channelId", "jobId");
