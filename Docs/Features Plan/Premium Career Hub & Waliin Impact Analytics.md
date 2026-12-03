# Waliin-Jobs: Implement Premium Career Hub & Waliin Impact Analytics

## Project Context

You are working on the existing Waliin-Jobs employment platform, an Ethiopian jobs aggregator with an existing candidate career workspace.

The project already includes or has implementation work for:

- Candidate registration, login, and authentication.
- Candidate profiles and career interests.
- CV builder and CV version management.
- Vacancy-specific application letter generation.
- Job matching.
- Candidate dashboard and career workspace.
- Job vacancy management and external job applications.
- Application tracking, including direct and external application workflows under development.
- AI service integration using Gemini and Groq.
- Backend: Node.js, Express, TypeScript, Prisma, PostgreSQL.
- Frontend: Next.js, TypeScript, and the existing UI component system.

The existing implementation may have evolved. Inspect the actual codebase before making assumptions.

## Main Objective

Implement two fully integrated modules:

1. **Premium Career Hub** — a hybrid membership and premium career-services system.
2. **Waliin Impact — Career Success & Employment Analytics** — an employment reporting, verification, KPI, and impact dashboard system.

These modules must integrate with the existing authentication, candidate profiles, job vacancies, application tracker, employer workflows, notifications, and administrative dashboard.

Do not rebuild the platform or create duplicate functionality.

---

# PART A — Mandatory Initial Audit

Before modifying code:

1. Inspect the backend and frontend project structures.
2. Read `IMPLEMENTATION_PLAN.md` and existing technical documentation.
3. Inspect the Prisma schema, existing migrations, and database relationships.
4. Identify existing:
   - User and role models.
   - Candidate profile models.
   - Employer/company models.
   - Job vacancy models.
   - JobApplication models.
   - ApplicationStatusHistory models.
   - CV and application-letter models.
   - Notification and audit-log infrastructure.
   - Admin and candidate dashboard components.
5. Inspect the existing application-tracking implementation and determine which direct and external application features are complete.
6. Identify existing APIs, middleware, authorization rules, and frontend conventions.
7. Identify any incomplete or previously implemented premium, membership, employment, or analytics features.

Create or update `IMPLEMENTATION_PLAN.md` with:

- Existing functionality.
- Missing functionality.
- Proposed integration approach.
- Database changes.
- API changes.
- Frontend changes.
- Security considerations.
- Implementation phases.
- Testing strategy.

Do not start duplicate servers if the existing development servers are already running.

Do not overwrite existing functionality simply to match this prompt.

---

# PART B — Module 1: Premium Career Hub

## 1. Hybrid Membership Model

Implement three premium access methods:

### A. Administrator whitelist
- Administrators can grant premium access to selected candidates.
- Support individual candidate selection and search.
- Record grant date, expiry date, reason, and granting administrator.
- Support revocation and suspension.
- Maintain a complete audit history.

### B. Paid subscription
- Design the membership and subscription architecture to support paid plans.
- Support configurable monthly and annual membership plans.
- Store subscription status, duration, payment reference, and renewal information where applicable.
- Do not invent or activate a payment provider.
- Do not collect real payments until a payment integration is explicitly configured.
- Keep payment processing behind a separate integration boundary.

### C. Promotional / complimentary access
- Allow administrators to grant temporary premium access.
- Support campaign, partnership, and promotional grants.
- Record the grant source, reason, start date, and expiration date.

## 2. Membership and Entitlement Architecture

Inspect existing models before adding new ones.

Implement or extend the equivalent of:

- MembershipPlan
- Membership
- PremiumWhitelist
- MembershipHistory
- UserEntitlement
- PaymentTransaction (only if required by an existing or configured payment integration)

Use existing naming conventions where possible.

Support membership states:

- PENDING
- ACTIVE
- EXPIRED
- SUSPENDED
- REVOKED
- CANCELLED

Implement one centralized entitlement service.

It must determine whether a user has access to a premium feature based on:

- Active membership.
- Membership source.
- Valid start and expiry dates.
- Account status.
- Specific feature entitlement.

Do not implement separate, inconsistent premium checks in individual pages.

All premium API access must be validated on the server.

Frontend visibility is not an authorization mechanism.

## 3. Premium Features

Integrate with existing career workspace features.

Implement the configurable entitlement structure for:

- Advanced CV optimization.
- Enhanced AI application assistance.
- Advanced job matching.
- AI career assistant.
- Interview preparation.
- Career development plans.
- Exclusive job opportunities.
- Priority job alerts.
- Advanced career analytics.
- Premium career resources and templates.

Reuse existing AI, CV, job matching, and notification services.

Do not duplicate these services.

Do not expose AI provider keys or sensitive configuration to the frontend.

Respect existing AI usage limits and consent requirements.

Premium feature limits should be configurable rather than scattered throughout the codebase.

## 4. Candidate Premium Experience

Add a Premium Career Hub to the existing candidate workspace.

Include:

- Premium overview.
- Available premium features.
- Current membership status.
- Membership source.
- Start and expiration dates.
- Available plans.
- Upgrade or access-request workflow.
- Membership history.
- Premium feature access indicators.

For free users, provide a professional premium information page.

Do not allow free users to access protected premium APIs by changing frontend URLs or requests.

## 5. Administrator Membership Management

Create an admin interface for:

- Candidate search.
- Whitelist management.
- Manual premium grants.
- Promotional grants.
- Membership activation.
- Suspension and revocation.
- Membership expiry.
- Membership history.
- Membership filtering and reporting.

Require a reason for sensitive manual membership actions.

Write an audit record for every grant, renewal, suspension, revocation, and administrative modification.

---

# PART C — Module 2: Employment Reporting & Verification

## 1. Employment Outcome Reporting

Create a candidate-facing Employment Outcomes section.

Allow authenticated candidates to report that they have obtained employment.

Capture:

- Employer or organization.
- Job title.
- Employment type.
- Employment start date.
- Optional end date.
- Related Waliin-Jobs vacancy, if applicable.
- Related application, if applicable.
- How the candidate found the opportunity.
- Whether the application was submitted directly through Waliin-Jobs or externally.
- Optional supporting evidence.
- Optional private notes.

Employment types should support:

- Full-time.
- Part-time.
- Contract.
- Internship.
- Self-employment.
- Other.

Candidates must only view and modify their own employment records, subject to verification-state restrictions.

## 2. Verification Methods

Support both candidate self-reporting and employer confirmation, with administrator review.

Use distinct verification states:

- SELF_REPORTED
- PENDING_EMPLOYER_CONFIRMATION
- EMPLOYER_CONFIRMED
- PENDING_ADMIN_REVIEW
- EVIDENCE_VERIFIED
- REJECTED
- DISPUTED

A candidate's self-report must never automatically count as a verified hire.

Employer-confirmed and evidence-verified outcomes may count as verified employment, subject to the platform's verification rules.

Keep the verification level and evidence source visible in internal reporting.

## 3. Employer Confirmation

Inspect the existing employer role and organization model.

Where employer accounts exist, implement an employment confirmation workflow.

Employers must be able to:

- View relevant applications for their own vacancies.
- Confirm that a candidate was hired.
- Confirm the job title and employment start date.
- Provide confirmation notes.
- Report changes to an employment outcome.

Strictly enforce employer organization and vacancy ownership.

An employer must not confirm or access another organization's candidates or applications.

If employer accounts are not yet available, implement the backend service and administrator-assisted workflow without inventing an insecure employer identity mechanism.

## 4. Administrator Verification Dashboard

Create a dedicated employment verification queue.

Administrators must be able to:

- Review candidate reports.
- Review employer confirmations.
- Review private supporting evidence.
- Approve claims.
- Reject claims.
- Request additional information.
- Mark conflicting claims as disputed.
- Record verification notes and decision reasons.
- View complete verification history.

All verification decisions must be audited with reviewer ID and timestamp.

Do not expose supporting evidence through public URLs.

Use authenticated, authorized file access and validate file type, file size, and upload security.

---

# PART D — Employment Attribution

Waliin-Jobs aggregates vacancies, and not every candidate applies directly through the platform.

Every employment outcome must therefore support an attribution category:

1. DIRECT_WALIIN_APPLICATION
2. EXTERNAL_TRACKED_APPLICATION
3. PLATFORM_ASSISTED_UNTRACKED_APPLICATION
4. UNKNOWN

Rules:

- Link an employment outcome to an existing JobApplication where possible.
- Reuse the existing application type and application history.
- Do not create a duplicate application record.
- Do not assume that clicking an external application link means an application was submitted.
- Do not claim a direct Waliin-Jobs placement when the candidate applied externally.
- Allow an outcome without a linked application, but classify its attribution accurately.

Keep application status and employment verification as separate concepts.

An employment report must not automatically change an application to a verified HIRED status.

Where the existing application tracker supports employer-managed recruitment statuses, integrate with it without duplicating its status history.

---

# PART E — Module 3: Waliin Impact Analytics

## 1. Dashboard Access

Implement two levels of analytics:

### Public Impact Dashboard
Display only aggregated, privacy-protected statistics.

### Administrator Impact Dashboard
Provide detailed analytics, filters, reporting, and authorized drill-downs.

Candidates may also see their own personal career statistics. Premium candidates may receive additional analytics features based on entitlement.

Do not expose candidate names, personal application records, supporting evidence, private employer information, or sensitive employment details in public responses.

## 2. Employment Success KPIs

Implement:

- Total registered candidates.
- Active job seekers.
- Total submitted applications.
- Unique candidates with verified employment.
- Total verified employment placements.
- Candidate-reported but unverified hires.
- Verified employment rate.
- Employment retention at 3, 6, and 12 months.

Clearly distinguish unique hired candidates from total employment placements.

One candidate may have multiple employment outcomes.

## 3. Recruitment Conversion KPIs

Implement:

- Applications started.
- Applications submitted.
- Applications under review.
- Shortlisted applications.
- Applications reaching interview.
- Offers issued.
- Offers accepted.
- Hires confirmed.
- Rejected applications.
- Withdrawn applications.

Calculate:

- Application completion rate.
- Shortlisting rate.
- Interview conversion rate.
- Interview-to-offer rate.
- Offer acceptance rate.
- Application-to-hire conversion rate.

Use clearly defined denominators and consistent application-level or candidate-level calculations.

Avoid division-by-zero errors.

## 4. Recruitment Speed KPIs

Implement:

- Average and median application-to-first-interview duration.
- Average and median application-to-offer duration.
- Average and median application-to-hire duration.
- Average employer response time.
- Time from registration to first application.
- Time from registration to verified employment.

Use actual timestamps from existing application status history and employment outcome records.

Do not fabricate dates or durations.

Exclude incomplete records from completed-duration calculations and document the calculation rules.

## 5. Platform Effectiveness KPIs

Implement:

- Candidate profiles completed.
- CVs generated.
- Application letters generated.
- Direct applications submitted.
- External applications recorded.
- Job matches generated.
- Candidates reaching interviews.
- Returning candidates.
- Premium feature usage.

Reuse existing records and analytics sources wherever possible.

## 6. Premium Membership KPIs

Implement:

- Total premium members.
- Active premium members.
- Whitelisted members.
- Subscription members.
- Promotional members.
- Expired memberships.
- Suspended memberships.
- Renewals.
- Free-to-premium conversion rate.
- Premium versus free verified employment outcomes.

Ensure that premium/free comparisons use equivalent reporting periods and explain cohort definitions.

Do not claim that premium membership causes higher employment success.

## 7. Employer KPIs

Implement:

- Registered employers.
- Active employers.
- Published vacancies.
- Applications received.
- Candidates shortlisted.
- Interviews conducted.
- Offers issued.
- Verified hires.
- Employer response rate.
- Median employer response time.

Respect employer organization permissions.

## 8. Public Impact Dashboard

Create a professional, responsive public dashboard titled:

**Waliin Impact — Career Success**

Include:

- Verified hired candidates.
- Verified employment placements.
- Active employers.
- Published vacancies.
- Employment success trends.
- Recruitment activity summary.
- Reporting period.
- Last updated date.
- Verification methodology.

Display only actual calculated database values.

Do not insert demonstration figures into production.

If no verified data exists, display a clear empty state rather than invented statistics.

Apply a configurable minimum aggregation threshold to prevent identifying individual candidates through small groups or highly specific filters.

---

# PART F — Database Architecture

Inspect existing Prisma models first.

Add only missing entities or extend existing models.

Potential entities include:

MembershipPlan
Membership
PremiumWhitelist
MembershipHistory
UserEntitlement
PaymentTransaction (conditional)

EmploymentOutcome
EmploymentVerification
EmploymentEvidence
EmploymentRetentionCheck
EmploymentAuditLog

KpiDefinition
KpiSnapshot
ImpactReport

Use existing User, CandidateProfile, EmployerOrganization, Job, JobApplication, ApplicationStatusHistory, and Notification models wherever possible.

Important database requirements:

- Correct foreign keys.
- Appropriate unique constraints.
- Appropriate indexes.
- Referential integrity.
- Safe deletion and retention behavior.
- Explicit timestamps.
- Transactional updates for sensitive workflows.
- Decimal types for monetary values if applicable.
- Consistent enum naming.
- No duplicate application history.

Use additive, safe Prisma migrations.

Do not reset the database.

Do not delete existing user, candidate, job, application, or career workspace data.

Do not run migrations against production.

---

# PART G — API and Authorization

Follow existing API conventions.

Create or extend API endpoints for:

Membership:
- Current candidate membership.
- Available membership plans.
- Candidate entitlements.
- Membership history.
- Access requests.

Admin membership:
- Whitelist management.
- Grant and revoke membership.
- Membership search and filtering.
- Membership reporting.

Employment:
- Candidate outcome reporting.
- Candidate outcome history.
- Evidence upload.
- Employer confirmation.
- Employment verification history.

Admin verification:
- Verification queue.
- Approve, reject, dispute, and request-information actions.
- Verification audit history.

Impact:
- Public impact summary.
- Admin impact summary.
- KPI details.
- Date and employer filters.
- Exportable reports where authorized.

Implement or reuse middleware for:

- Authentication.
- Candidate ownership.
- Administrator authorization.
- Employer organization scope.
- Premium entitlement.
- File access authorization.

Protect against:

- IDOR vulnerabilities.
- Unauthorized membership modification.
- Unauthorized employment verification.
- Cross-employer data access.
- Privilege escalation.
- Public access to private documents.
- Insecure direct object references.
- Mass assignment.
- Invalid external links.
- Duplicate verification actions.

Never trust user-supplied role, candidate ID, employer ID, membership status, or verification status without server-side validation.

---

# PART H — UI/UX Requirements

Maintain the existing Waliin-Jobs brand identity, layout, typography, colors, sidebar, responsiveness, and reusable components.

Do not redesign unrelated pages.

Use professional enterprise dashboard patterns.

Implement:

### Candidate
- Premium Career Hub.
- Membership details.
- Employment Outcomes.
- Report Employment Outcome.
- Verification status and history.
- Personal career analytics.

### Employer
- Employment confirmation workflow.
- Recruitment metrics.
- Existing vacancy and application integration.

### Administrator
- Membership management.
- Whitelist management.
- Employment verification.
- Waliin Impact analytics.
- KPI reports.

### Public
- Waliin Impact summary.

Include loading states, empty states, validation messages, error handling, confirmation dialogs, pagination, and accessible forms.

Use responsive layouts for desktop, tablet, and mobile.

---

# PART I — Notifications

Reuse the existing notification system.

Implement relevant notifications for:

- Membership granted.
- Membership expiring.
- Membership expired.
- Membership suspended or revoked.
- Employment report submitted.
- Employer confirmation received.
- Verification approved.
- Verification rejected.
- Additional evidence requested.
- Employment retention follow-up.

Avoid duplicate notifications.

Use appropriate preferences and avoid exposing private employment details in notification previews.

---

# PART J — KPI Calculation and Data Integrity

Create a centralized KPI calculation service.

Do not calculate important business KPIs independently in different frontend components.

For every KPI, define:

- Name.
- Description.
- Formula.
- Data source.
- Reporting period.
- Inclusion criteria.
- Exclusion criteria.
- Whether the metric is candidate-level, application-level, or placement-level.
- Whether it includes only verified employment.

Use the existing database as the source of truth.

Use scheduled snapshots only where useful for performance.

Ensure snapshot calculations are reproducible and idempotent.

Record snapshot date and reporting period.

Do not silently modify historical KPI results when application or employment records change. Define how corrections and recalculations are handled.

---

# PART K — Testing and Quality Assurance

Write and execute tests for:

### Membership
- Whitelist grant.
- Promotional grant.
- Subscription entitlement architecture.
- Membership expiry.
- Membership suspension and revocation.
- Premium feature access.
- Unauthorized free-user access.
- Admin-only membership management.

### Employment
- Candidate self-reporting.
- Candidate ownership restrictions.
- Employer confirmation.
- Employer organization restrictions.
- Administrator verification.
- Evidence access restrictions.
- Duplicate claims.
- Disputed and rejected claims.
- Retention follow-up.

### Analytics
- Unique verified hired candidates.
- Multiple placements for one candidate.
- Self-reported versus verified employment.
- Direct versus external attribution.
- Correct conversion formulas.
- Empty datasets.
- Zero denominators.
- Reporting date boundaries.
- Privacy aggregation thresholds.
- Premium/free cohort comparisons.

### Regression
- Existing registration and login.
- Candidate profile.
- CV builder.
- Application letters.
- Job matching.
- Job search.
- Direct application workflow.
- External application tracking.
- Existing admin functionality.
- Existing notifications.

Run:

- Backend lint.
- Backend TypeScript typecheck.
- Backend tests.
- Frontend lint.
- Frontend TypeScript typecheck.
- Frontend tests.
- Production builds.

Fix newly introduced errors.

Report pre-existing errors separately.

Do not claim that tests passed unless they were actually executed.

---

# PART L — Implementation Execution Rules

Implement the work in the following order:

1. Audit existing codebase and update implementation plan.
2. Finalize data model and authorization design.
3. Implement membership and entitlement backend.
4. Implement premium membership administration.
5. Implement Premium Career Hub frontend.
6. Implement candidate employment reporting.
7. Implement employer confirmation and administrator verification.
8. Implement employment attribution.
9. Implement centralized KPI calculation.
10. Implement administrator impact dashboard.
11. Implement public impact summary.
12. Add notifications and reporting.
13. Complete security and regression tests.
14. Update documentation and implementation plan.

Work end-to-end in manageable phases.

Do not stop after creating schema files, interfaces, mockups, or placeholder endpoints.

Complete the actual backend, frontend, database integration, validation, and tests for each phase.

Do not create fake data or claim functionality is complete when only its UI exists.

Do not use static or hardcoded KPI values.

Do not remove or break existing features.

Do not deploy to production or execute production migrations.

If a required dependency, payment provider, employer account capability, or business rule is unavailable, implement the safe supported parts and document the exact blocker rather than inventing functionality.

## Final Delivery Report

When finished, provide:

1. Summary of implemented functionality.
2. Files created and modified.
3. Database schema changes.
4. Migration name and application status.
5. API endpoints.
6. Frontend routes and components.
7. Membership and authorization behavior.
8. Employment verification workflow.
9. KPI formulas and data sources.
10. Security controls.
11. Tests executed and actual results.
12. Known limitations and remaining tasks.
13. Local testing instructions.
14. Production deployment prerequisites.

Update `IMPLEMENTATION_PLAN.md` with completed, partially completed, and pending tasks.

**Final objective:** Deliver a secure, maintainable Premium Career Hub and Waliin Impact analytics system that works with the existing Waliin-Jobs career workspace and application tracker without rebuilding or compromising the current platform.