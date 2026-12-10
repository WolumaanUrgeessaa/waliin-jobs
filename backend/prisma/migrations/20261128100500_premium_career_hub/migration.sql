CREATE TYPE "MembershipSource" AS ENUM ('ADMIN_WHITELIST', 'PAID', 'PROMOTIONAL');
CREATE TYPE "MembershipStatus" AS ENUM ('PENDING', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'REVOKED', 'CANCELLED');
CREATE TYPE "MembershipAction" AS ENUM ('GRANTED', 'RENEWED', 'ACTIVATED', 'SUSPENDED', 'REVOKED', 'CANCELLED', 'EXPIRED', 'MODIFIED', 'ACCESS_REQUESTED');

CREATE TABLE "MembershipPlan" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "billingCycle" TEXT NOT NULL,
    "priceAmount" INTEGER,
    "currency" TEXT NOT NULL DEFAULT 'ETB',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "features" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "MembershipPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Membership" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "planId" UUID,
    "source" "MembershipSource" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "renewalAt" TIMESTAMP(3),
    "paymentReference" TEXT,
    "reason" TEXT,
    "grantedByUserId" UUID,
    "suspendedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PremiumWhitelist" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'ADMIN_WHITELIST',
    "campaignName" TEXT,
    "reason" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "grantedByUserId" UUID NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PremiumWhitelist_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MembershipHistory" (
    "id" UUID NOT NULL,
    "membershipId" UUID,
    "userId" UUID NOT NULL,
    "action" "MembershipAction" NOT NULL,
    "source" "MembershipSource",
    "reason" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "actorUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MembershipHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserEntitlement" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "membershipId" UUID,
    "feature" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserEntitlement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MembershipPlan_slug_key" ON "MembershipPlan"("slug");
CREATE INDEX "MembershipPlan_isActive_billingCycle_idx" ON "MembershipPlan"("isActive", "billingCycle");
CREATE UNIQUE INDEX "Membership_userId_key" ON "Membership"("userId");
CREATE INDEX "Membership_status_expiresAt_idx" ON "Membership"("status", "expiresAt");
CREATE INDEX "Membership_source_idx" ON "Membership"("source");
CREATE UNIQUE INDEX "PremiumWhitelist_userId_key" ON "PremiumWhitelist"("userId");
CREATE INDEX "PremiumWhitelist_expiresAt_idx" ON "PremiumWhitelist"("expiresAt");
CREATE INDEX "PremiumWhitelist_revokedAt_idx" ON "PremiumWhitelist"("revokedAt");
CREATE INDEX "MembershipHistory_userId_createdAt_idx" ON "MembershipHistory"("userId", "createdAt" DESC);
CREATE INDEX "MembershipHistory_action_idx" ON "MembershipHistory"("action");
CREATE UNIQUE INDEX "UserEntitlement_userId_feature_key" ON "UserEntitlement"("userId", "feature");
CREATE INDEX "UserEntitlement_isEnabled_expiresAt_idx" ON "UserEntitlement"("isEnabled", "expiresAt");

ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MembershipPlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_grantedByUserId_fkey" FOREIGN KEY ("grantedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PremiumWhitelist" ADD CONSTRAINT "PremiumWhitelist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PremiumWhitelist" ADD CONSTRAINT "PremiumWhitelist_grantedByUserId_fkey" FOREIGN KEY ("grantedByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MembershipHistory" ADD CONSTRAINT "MembershipHistory_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MembershipHistory" ADD CONSTRAINT "MembershipHistory_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserEntitlement" ADD CONSTRAINT "UserEntitlement_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
