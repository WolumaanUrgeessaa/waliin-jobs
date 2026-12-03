CREATE TYPE "EmploymentTypeReported" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'SELF_EMPLOYED', 'OTHER');
CREATE TYPE "EmploymentVerificationStatus" AS ENUM ('SELF_REPORTED', 'PENDING_ADMIN_REVIEW', 'EMPLOYER_CONFIRMED', 'EVIDENCE_VERIFIED', 'REJECTED', 'DISPUTED');
CREATE TYPE "EmploymentAttribution" AS ENUM ('DIRECT_WALIIN_APPLICATION', 'EXTERNAL_TRACKED_APPLICATION', 'PLATFORM_ASSISTED_UNTRACKED_APPLICATION', 'UNKNOWN');

CREATE TABLE "EmploymentOutcome" (
  "id" UUID NOT NULL,
  "profileId" UUID NOT NULL,
  "employerName" VARCHAR(200) NOT NULL,
  "jobTitle" VARCHAR(200) NOT NULL,
  "employmentType" "EmploymentTypeReported" NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "endedAt" TIMESTAMP(3),
  "jobId" UUID,
  "applicationId" UUID,
  "discoverySource" VARCHAR(300) NOT NULL,
  "attribution" "EmploymentAttribution" NOT NULL DEFAULT 'UNKNOWN',
  "verificationStatus" "EmploymentVerificationStatus" NOT NULL DEFAULT 'SELF_REPORTED',
  "evidenceStorageKey" TEXT,
  "privateNotes" TEXT,
  "decisionReason" TEXT,
  "reviewedByUserId" UUID,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmploymentOutcome_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "EmploymentOutcomeEvent" (
  "id" UUID NOT NULL,
  "outcomeId" UUID NOT NULL,
  "actorUserId" UUID,
  "fromStatus" "EmploymentVerificationStatus",
  "toStatus" "EmploymentVerificationStatus" NOT NULL,
  "action" VARCHAR(40) NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmploymentOutcomeEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EmploymentOutcome_verificationStatus_createdAt_idx" ON "EmploymentOutcome"("verificationStatus", "createdAt");
CREATE INDEX "EmploymentOutcome_profileId_startedAt_idx" ON "EmploymentOutcome"("profileId", "startedAt" DESC);
CREATE INDEX "EmploymentOutcome_jobId_idx" ON "EmploymentOutcome"("jobId");
CREATE INDEX "EmploymentOutcome_applicationId_idx" ON "EmploymentOutcome"("applicationId");
CREATE INDEX "EmploymentOutcomeEvent_outcomeId_createdAt_idx" ON "EmploymentOutcomeEvent"("outcomeId", "createdAt" DESC);
ALTER TABLE "EmploymentOutcome" ADD CONSTRAINT "EmploymentOutcome_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmploymentOutcome" ADD CONSTRAINT "EmploymentOutcome_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EmploymentOutcome" ADD CONSTRAINT "EmploymentOutcome_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EmploymentOutcome" ADD CONSTRAINT "EmploymentOutcome_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EmploymentOutcomeEvent" ADD CONSTRAINT "EmploymentOutcomeEvent_outcomeId_fkey" FOREIGN KEY ("outcomeId") REFERENCES "EmploymentOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmploymentOutcomeEvent" ADD CONSTRAINT "EmploymentOutcomeEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
