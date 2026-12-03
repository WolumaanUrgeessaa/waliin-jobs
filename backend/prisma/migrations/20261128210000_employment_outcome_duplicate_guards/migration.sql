CREATE UNIQUE INDEX "EmploymentOutcome_profileId_applicationId_key" ON "EmploymentOutcome"("profileId", "applicationId");
CREATE UNIQUE INDEX "EmploymentOutcome_profileId_employerName_jobTitle_startedAt_key" ON "EmploymentOutcome"("profileId", "employerName", "jobTitle", "startedAt");
