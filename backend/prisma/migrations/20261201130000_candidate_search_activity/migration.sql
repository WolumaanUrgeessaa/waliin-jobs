CREATE TABLE "CandidateSearchActivity" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "profileId" UUID NOT NULL,
    "activityDate" DATE NOT NULL,
    "searchCount" INTEGER NOT NULL DEFAULT 0,
    "keywordSearchCount" INTEGER NOT NULL DEFAULT 0,
    "lastSearchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CandidateSearchActivity_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CandidateSearchActivity_profileId_activityDate_key"
    ON "CandidateSearchActivity"("profileId", "activityDate");

CREATE INDEX "CandidateSearchActivity_profileId_activityDate_idx"
    ON "CandidateSearchActivity"("profileId", "activityDate" DESC);

ALTER TABLE "CandidateSearchActivity"
    ADD CONSTRAINT "CandidateSearchActivity_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "CandidateProfile"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
