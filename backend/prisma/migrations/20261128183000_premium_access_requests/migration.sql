CREATE TYPE "PremiumAccessRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'DENIED');

ALTER TYPE "MembershipAction" ADD VALUE 'ACCESS_APPROVED';
ALTER TYPE "MembershipAction" ADD VALUE 'ACCESS_DENIED';

CREATE TABLE "PremiumAccessRequest" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "planId" UUID,
    "reason" TEXT,
    "status" "PremiumAccessRequestStatus" NOT NULL DEFAULT 'PENDING',
    "decisionReason" TEXT,
    "decidedByUserId" UUID,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PremiumAccessRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PremiumAccessRequest_status_createdAt_idx" ON "PremiumAccessRequest"("status", "createdAt" DESC);
CREATE INDEX "PremiumAccessRequest_userId_status_createdAt_idx" ON "PremiumAccessRequest"("userId", "status", "createdAt" DESC);

ALTER TABLE "PremiumAccessRequest" ADD CONSTRAINT "PremiumAccessRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PremiumAccessRequest" ADD CONSTRAINT "PremiumAccessRequest_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MembershipPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PremiumAccessRequest" ADD CONSTRAINT "PremiumAccessRequest_decidedByUserId_fkey" FOREIGN KEY ("decidedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
