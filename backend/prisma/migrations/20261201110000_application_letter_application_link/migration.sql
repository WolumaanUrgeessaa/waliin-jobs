ALTER TABLE "ApplicationLetter"
  ADD COLUMN "applicationId" UUID;

CREATE INDEX "ApplicationLetter_applicationId_idx"
  ON "ApplicationLetter"("applicationId");

ALTER TABLE "ApplicationLetter"
  ADD CONSTRAINT "ApplicationLetter_applicationId_fkey"
  FOREIGN KEY ("applicationId") REFERENCES "JobApplication"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;