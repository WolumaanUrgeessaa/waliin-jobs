ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'EMPLOYER';

CREATE TYPE "EmployerOrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "EmployerMembershipRole" AS ENUM ('OWNER', 'RECRUITER');
CREATE TYPE "EmployerMembershipStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'REVOKED');

CREATE TABLE "EmployerOrganization" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "status" "EmployerOrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EmployerOrganization_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmployerMembership" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "EmployerMembershipRole" NOT NULL,
    "status" "EmployerMembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EmployerMembership_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmployerInvitation" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "role" "EmployerMembershipRole" NOT NULL DEFAULT 'RECRUITER',
    "tokenHash" VARCHAR(64) NOT NULL,
    "invitedByUserId" UUID,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EmployerInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmployerMembership_organizationId_userId_key"
    ON "EmployerMembership"("organizationId", "userId");
CREATE INDEX "EmployerMembership_userId_status_idx"
    ON "EmployerMembership"("userId", "status");
CREATE INDEX "EmployerMembership_organizationId_status_role_idx"
    ON "EmployerMembership"("organizationId", "status", "role");
CREATE UNIQUE INDEX "EmployerInvitation_tokenHash_key"
    ON "EmployerInvitation"("tokenHash");
CREATE INDEX "EmployerInvitation_organizationId_email_acceptedAt_revokedAt_idx"
    ON "EmployerInvitation"("organizationId", "email", "acceptedAt", "revokedAt");
CREATE INDEX "EmployerInvitation_email_expiresAt_idx"
    ON "EmployerInvitation"("email", "expiresAt");
CREATE INDEX "EmployerOrganization_status_createdAt_idx"
    ON "EmployerOrganization"("status", "createdAt" DESC);

ALTER TABLE "EmployerOrganization"
    ADD CONSTRAINT "EmployerOrganization_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EmployerMembership"
    ADD CONSTRAINT "EmployerMembership_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "EmployerOrganization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployerMembership"
    ADD CONSTRAINT "EmployerMembership_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployerInvitation"
    ADD CONSTRAINT "EmployerInvitation_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "EmployerOrganization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployerInvitation"
    ADD CONSTRAINT "EmployerInvitation_invitedByUserId_fkey"
    FOREIGN KEY ("invitedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Job" ADD COLUMN "employerOrganizationId" UUID;
CREATE INDEX "Job_employerOrganizationId_status_idx"
    ON "Job"("employerOrganizationId", "status");
ALTER TABLE "Job"
    ADD CONSTRAINT "Job_employerOrganizationId_fkey"
    FOREIGN KEY ("employerOrganizationId") REFERENCES "EmployerOrganization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
