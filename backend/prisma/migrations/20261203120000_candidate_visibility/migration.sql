ALTER TABLE "CandidateProfile"
ADD COLUMN "recruiterDiscoverable" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "CandidateVisibilityActivity" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "activityDate" DATE NOT NULL,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CandidateVisibilityActivity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CandidateVisibilityActivity_profileId_activityDate_key"
ON "CandidateVisibilityActivity"("profileId", "activityDate");

CREATE INDEX "CandidateVisibilityActivity_profileId_activityDate_idx"
ON "CandidateVisibilityActivity"("profileId", "activityDate" DESC);

ALTER TABLE "CandidateVisibilityActivity"
ADD CONSTRAINT "CandidateVisibilityActivity_profileId_fkey"
FOREIGN KEY ("profileId") REFERENCES "CandidateProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
