# Waliin-Jobs: Direct Job Application & Unified Application Tracking System

## Objective

Extend the existing Waliin-Jobs platform to support direct job applications, external application tracking, and a unified application management system.

The goal is to allow candidates to discover vacancies, apply directly through Waliin-Jobs where supported, track external applications, and monitor their recruitment progress from a centralized dashboard.

IMPORTANT: The existing application already has candidate authentication, profile management, AI-powered CV generation, application-letter generation, job matching, Gemini/Groq integration, Prisma, PostgreSQL, and a job aggregation system.

Build upon the existing implementation. Do not rebuild the application or duplicate existing functionality.

## 1. Application Methods

Support two application methods.

### A. Direct Applications

Allow candidates to apply directly through Waliin-Jobs.

Requirements:

1. Add a clear "Apply Now" action for vacancies configured to accept direct applications.
2. Require candidate authentication.
3. Retrieve the candidate's saved profile information.
4. Allow candidates to select an existing CV or generate a vacancy-specific CV using the existing CV builder.
5. Allow candidates to select or generate an application letter using the existing letter generator.
6. Allow an optional cover message.
7. Display an application review screen before submission.
8. Obtain the required candidate consent.
9. Submit the application securely.
10. Generate a unique application reference number.
11. Display a successful submission confirmation.
12. Save the application and submitted document snapshots.
13. Send an application confirmation notification.

Prevent duplicate active applications for the same candidate and vacancy unless an authorized reapplication workflow explicitly permits them.

Once submitted, preserve the original application documents and application details as historical snapshots. Subsequent profile or CV edits must not modify submitted applications.

### B. External Applications

Support vacancies where applications are handled outside Waliin-Jobs.

Requirements:

1. Display "Apply on Employer Website", "Apply via Email", or an appropriate external application action.
2. Open the verified external application URL or email destination.
3. Allow candidates to record an external application.
4. Provide a confirmation step asking whether the application was actually submitted.
5. Allow candidates to record the submission date and method.
6. Generate a Waliin-Jobs tracking reference.
7. Allow candidates to manually maintain their external application status.
8. Clearly distinguish externally tracked applications from applications submitted through Waliin-Jobs.

IMPORTANT: Clicking an external application link must never automatically mark an application as submitted.

Do not claim that an external application was received or reviewed unless that information has been independently verified.

## 2. Vacancy Application Configuration

Extend the existing job model appropriately.

Support application configuration:

- DIRECT: Applications accepted inside Waliin-Jobs.
- EXTERNAL: Applications submitted through an external destination.
- BOTH: Both methods are available.

Support the following configuration where applicable:

- Application URL.
- Application email.
- Application instructions.
- Application deadline.
- Required CV.
- Required application letter.
- Optional supporting documents.
- Application availability.
- Vacancy-specific application settings.

For aggregated vacancies, preserve the original source and application destination.

Do not automatically enable direct applications for third-party vacancies. Direct application availability must be explicitly configured and authorized.

## 3. Candidate Application Dashboard

Create a professional "My Applications" workspace.

Include summary statistics:

- Total applications.
- Submitted applications.
- Under review.
- Shortlisted.
- Interviews.
- Offers.
- Hired.
- Rejected.
- Withdrawn.

Provide:

- Searchable application list.
- Status filters.
- Application-type filters.
- Date filters.
- Sorting.
- Pagination.
- Application detail pages.
- Submitted document history.
- Application reference numbers.
- Status timelines.
- Interview details.
- Private candidate notes.
- Follow-up reminders.

Make the dashboard responsive and consistent with existing Waliin-Jobs branding.

## 4. Application Lifecycle and Status Management

Implement configurable application statuses.

Initial statuses:

- DRAFT
- SUBMITTED
- UNDER_REVIEW
- SHORTLISTED
- ASSESSMENT
- INTERVIEW_SCHEDULED
- INTERVIEW_COMPLETED
- OFFERED
- HIRED
- REJECTED
- WITHDRAWN

Requirements:

1. Record every status transition.
2. Record previous status and new status.
3. Record the actor responsible for the change.
4. Store timestamps and optional explanations.
5. Validate permitted status transitions.
6. Allow candidates to withdraw eligible applications.
7. Restrict employer and administrator status updates according to permissions.
8. Keep external application tracking separate from verified employer recruitment decisions.
9. Calculate "No Response" as a tracking condition rather than an assumed rejection or employer decision.

Never allow candidates to mark their direct applications as shortlisted, interviewed, offered, or hired.

## 5. Employer and Administrator Recruitment Dashboard

Inspect the existing role and authorization architecture.

Implement the appropriate recruitment management interface.

Authorized recruitment users should be able to:

- View applications for vacancies they are authorized to manage.
- Search and filter applicants.
- Review candidate profiles and submitted CVs.
- View application letters and supporting documents.
- Shortlist candidates.
- Update application statuses.
- Record recruitment feedback.
- Schedule interviews.
- Record interview outcomes.
- Issue and record offers.
- Reject applications with optional explanations.
- Maintain internal recruitment notes.
- Review application history.

If the existing system does not support employer accounts, implement an administrator-managed recruitment workflow first.

Do not introduce an insecure employer role or allow employers to access unrelated vacancies or candidate applications.

## 6. Interview Management

Implement interview scheduling.

Support:

- Interview title and type.
- Date and time.
- Time zone.
- Physical location.
- Online meeting URL.
- Interview instructions.
- Interview status.
- Optional feedback and outcome.

Allow authorized recruitment users to schedule and update interviews.

Notify candidates when interview details change.

Allow candidates to view interview details and confirm attendance where appropriate.

## 7. Notifications and Reminders

Integrate with the existing notification and email infrastructure.

Support notifications for:

- Application submission confirmation.
- Application status changes.
- Shortlisting.
- Interview scheduling.
- Interview rescheduling.
- Job offers.
- Rejections.
- Application withdrawals.
- Upcoming interviews.
- Candidate follow-up reminders.

Respect existing email configuration and notification preferences.

Avoid duplicate notifications when the same event is processed more than once.

## 8. Database Architecture

Inspect the existing Prisma schema before adding models.

Reuse existing candidate, job, authentication, document, and notification models wherever possible.

Implement the necessary entities and relationships for:

- JobApplication
- ApplicationStatusHistory
- ApplicationDocument
- Interview
- ApplicationNote
- ApplicationReminder
- ApplicationNotification, only if existing notification infrastructure cannot support the workflow.

Each application should maintain:

- Unique reference number.
- Candidate ID.
- Job ID.
- Application type.
- Submission method.
- Current status.
- Submission timestamp.
- Submitted CV snapshot or immutable document reference.
- Submitted application-letter snapshot or immutable document reference.
- External application destination where applicable.
- Creation and modification timestamps.

Add appropriate:

- Foreign keys.
- Unique constraints.
- Indexes.
- Ownership constraints.
- Cascading and retention rules.

Do not duplicate existing models unnecessarily.

Use versioned, additive Prisma migrations. Preserve existing data.

Do not reset the database or delete existing Docker volumes.

## 9. Security and Privacy

Implement strict role-based and ownership-based authorization.

Requirements:

- Candidates can only access their own applications.
- Recruitment users can only access applications for authorized vacancies.
- Administrators can manage records according to their permissions.
- Prevent IDOR vulnerabilities.
- Validate all API requests server-side.
- Protect uploaded documents and CVs.
- Prevent unauthorized document downloads.
- Validate file types and sizes.
- Secure external application URLs against unsafe redirect destinations.
- Maintain audit trails for important recruitment actions.
- Protect candidate personal information.
- Apply suitable document retention and privacy policies.

## 10. AI Integration

Reuse the existing Gemini/Groq service.

Integrate AI carefully for optional assistance such as:

- Explaining vacancy requirements.
- Suggesting relevant CV improvements.
- Identifying missing application information.
- Preparing interview questions.
- Helping candidates prepare for interviews.

Do not use AI to automatically reject candidates or make final recruitment decisions.

AI must not invent candidate qualifications or employment history.

Respect AI consent, free-tier configuration, quotas, and existing provider safeguards.

## 11. Testing and Acceptance Criteria

Verify the following end-to-end scenarios:

1. Candidate registers and signs in.
2. Candidate views an eligible direct-application vacancy.
3. Candidate selects a CV and application letter.
4. Candidate reviews and submits an application.
5. System creates a unique application reference.
6. Candidate sees the submitted application in My Applications.
7. Authorized recruitment user reviews the application.
8. Recruitment user shortlists the candidate.
9. Candidate receives a status notification.
10. Recruitment user schedules an interview.
11. Candidate views the interview details.
12. Recruitment user records a final decision.
13. Candidate tracks an external vacancy and manually records submission.
14. Candidate updates an eligible external application status.
15. Unauthorized users cannot access another candidate's records.
16. Duplicate applications are prevented appropriately.
17. Existing job aggregation and job-board functionality remain operational.

Run backend and frontend linting, type checks, automated tests, and production builds.

## 12. Implementation Workflow

PHASE 1: Audit existing job, candidate, application, authentication, document, and notification architecture.

PHASE 2: Implement application data models and safe database migrations.

PHASE 3: Implement direct application backend APIs and document snapshots.

PHASE 4: Implement external application tracking.

PHASE 5: Build the candidate My Applications dashboard.

PHASE 6: Build administrator/recruitment application management.

PHASE 7: Implement interview scheduling and notifications.

PHASE 8: Perform security, integration, and regression testing.

Do not stop after creating the database schema or API placeholders. Complete the end-to-end workflows.

## Final Deliverables

Provide:

1. Direct application functionality.
2. External application tracking.
3. Candidate application dashboard.
4. Recruitment management interface.
5. Application status history.
6. Interview scheduling.
7. Notification integration.
8. Database migrations.
9. Automated tests.
10. Updated technical documentation.

Update IMPLEMENTATION_PLAN.md with actual implementation results.

At completion, provide modified files, migration status, test results, known limitations, and local verification URLs.

Do not claim functionality is complete unless it has been implemented and tested.