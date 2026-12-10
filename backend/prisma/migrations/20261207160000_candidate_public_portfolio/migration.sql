ALTER TABLE "CandidateProfile"
  ADD COLUMN "portfolioSlug" TEXT,
  ADD COLUMN "portfolioVisible" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "CandidateProfile_portfolioSlug_key" ON "CandidateProfile"("portfolioSlug");
