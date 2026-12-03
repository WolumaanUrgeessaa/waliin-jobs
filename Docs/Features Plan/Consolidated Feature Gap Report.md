# Consolidated Feature Gap Report

**Audit date:** 2026-11-28  
**Scope:** [Premium Career Hub & Waliin Impact Analytics](./Premium%20Career%20Hub%20%26%20Waliin%20Impact%20Analytics.md) and [Direct Job Application & Unified Application Tracking System](./Direct%20Job%20Application%20%26%20Unified%20Application%20Tracking%20System.md)  
**Purpose:** Implementation handoff for Codex. This is a code-inspection audit, not a claim that every acceptance scenario has been tested.

## Executive summary

The application-tracking plan is **substantially implemented**, with several dashboard, notification, and reapplication gaps.

The Premium Career Hub has a **partial foundation**: membership schema, an entitlement snapshot service, a candidate premium page, and basic administrator grant/suspend/revoke APIs and UI exist. Premium feature access is not actually enforced. Employment reporting/verification and Waliin Impact analytics are **not implemented**.

Do not rebuild the existing career workspace or application tracker. Extend the existing routes, models, services, notifications, and UI.

## Existing capabilities to preserve and reuse

- Candidate authentication, role checks, CSRF, candidate profiles, saved CVs and letters (including structured CV editing, formatted preview/export, styled deterministic letters with confirmed regeneration, and application-linked generation), AI career/CV assistance, explainable deterministic match evidence/recommendations, and premium-gated heuristic CV analysis with exact-term coverage and a quality checklist.
- Job application configuration (`DIRECT`, `EXTERNAL`, `BOTH`), job application mode defaulting to `EXTERNAL`, apply URL/email/instructions, deadline, and required CV/letter fields.
- Candidate direct applications and external tracking, application references, snapshots, status history, interviews, candidate notes, reminders, notification outbox, and admin/editor application review.
- Additive Prisma migration patterns. The premium migration `20261128100500_premium_career_hub` was applied and previously verified; do not reset the database or Docker volumes.
- Existing AI provider safeguards and account/profile ownership checks.

Key existing implementation locations:

- `backend/src/routes/applications.ts`
- `backend/src/routes/admin/applications.ts`
- `backend/src/services/applicationWorkflow.ts`
- `backend/src/services/applicationNotificationOutbox.ts`
- `backend/src/services/premiumEntitlements.ts`
- `backend/prisma/schema.prisma`
- `frontend/src/app/career/applications/`
- `frontend/src/app/admin/(panel)/applications/`
- `frontend/src/app/career/premium/page.tsx`
- `frontend/src/app/admin/(panel)/premium/page.tsx`

## Priority 0 — Fix premium authorization and entitlement correctness

- [x] Make premium administration ADMIN-only. The premium router is mounted with `requireRole('ADMIN')`.
- [x] Ensure suspension/revocation disables every active access path. Suspend, cancel, and revoke also invalidate whitelist access.
- [x] Keep paid activation unavailable until a verified payment integration exists; the grant API returns `PAYMENT_INTEGRATION_REQUIRED` for `PAID`.
- [x] Define canonical feature behavior: known plan features only; active planless complimentary whitelist grants the canonical full feature set.
- [x] Display effective expiry and inactive-account status consistently.
- [x] Add entitlement/authorization regression tests for the listed cases (backend suite includes focused premium tests; editor-vs-admin is covered by admin route tests).

## Premium Career Hub — remaining implementation

### Membership plans and lifecycle

- [!] Monthly and annual plans/features can be configured in the ADMIN UI. No default price/plan is seeded, and configurable limits remain unimplemented.
- [x] ADMIN plan CRUD and feature assignment are implemented.
- [!] Lifecycle includes grant/renewal, cancellation, suspension/revocation, scheduled expiry and history/search; complete reporting and notifications are still missing.
- [ ] Reconcile the one-membership-per-user constraint with durable renewal/subscription-term history.
- [x] Real payment collection and manual paid activation remain disabled.

### Premium feature enforcement and candidate experience

- [x] Premium CV vacancy analysis is gated server-side by the existing `advanced_cv_optimization` entitlement; the core existing CV creation/editing/application-selection workflows remain available under the established policy.
- [x] CV AI suggestions can now target the professional summary or one saved work-experience description at a time. Suggestions remain drafts until saved and use the existing external-AI consent, ownership, and rate-limit checks.
- [!] `hasPremiumFeature` is used by candidate personal analytics and CV vacancy analysis. Existing general AI/matching/assistant operations remain ungated until the free-versus-premium product policy is finalized.
- [ ] Map and gate each premium-only capability server-side; this remains a major product/implementation gap.
- [ ] Add configurable feature limits centrally without bypassing AI consent and quotas.
- [!] Access requests support ADMIN search and approve/deny decisions with reason/history/audit; email/in-app decision notifications and end-to-end testing remain.
- [!] Admin candidate search supports membership filters and displays recent history; full reporting/export remains.

## Employment Outcomes and verification — partial foundation implemented

- [!] Candidate-owned outcome records, core fields, application/job links, source, inferred attribution, and private notes are implemented. Evidence reference exists in schema, but evidence upload/access is not implemented.
- [!] Self-reported, pending admin review, employer-confirmed, evidence-verified, rejected, and disputed states exist; employer-pending is deferred because there is no employer identity model. Self-reports do not count as verified hires.
- [!] Candidate report/list/edit APIs and UI exist with owner checks, self-reported/rejected edit controls, linked application selection and history; complete transition/review history controls remain.
- [x] There is no employer role or employer organization model; administrator-assisted review is implemented without inventing employer identity or access controls.
- [!] ADMIN-only review queue, confirm/reject/dispute/request-information actions, reviewer/time/reason and event history exist; request-information follow-up and decision notifications need completion.
- [ ] Add authenticated private evidence storage/access with file type, size, and upload validation. Never use public evidence URLs.
- [ ] Add retention follow-up records/workflows and notifications.
- [x] Employment verification stays separate from application status; outcome submission/review never changes an application to `HIRED`.

## Employment attribution — implemented foundation

- [x] Add the four attribution categories; linked application type determines direct vs external, job-only relation is platform-assisted/untracked, and no relation is unknown.
- [x] Link to an owned existing `JobApplication` where appropriate; outcome reporting creates no application/history records.
- [x] Only an explicitly recorded external application is attributed external; an external link click alone cannot create a linked application or direct attribution.
- [x] Allow reports without a linked application and classify them as platform-assisted/untracked when related to a Waliin job, otherwise unknown.

## Waliin Impact Analytics — partial foundation implemented

- [!] Central KPI service defines formulas for current candidate, application and verified-employment counts/rates. Most requested KPI families and date-window logic remain.
- [!] Public responsive **Waliin Impact — Career Success** page uses calculated data, timestamp, methodology, configured threshold (default 5), suppression and empty state; period filters and trend charts remain.
- [!] ADMIN-only current summary page/API exists; filters, drill-down and export remain.
- [x] Candidate personal counts API is premium-gated through the centralized entitlement service.
- [!] Implemented: candidates, active job seekers, submitted applications, unique verified hires, verified placements, self-reported outcomes and verified employment rate. 3/6/12-month retention remains.
- [!] Current status counts and application-to-hire rate exist; started/submitted funnel denominator rules, interview/offer/acceptance conversions remain incomplete. Zero denominators return null.
- [ ] Implement recruitment speed KPIs from actual histories/outcome timestamps; no time-to-outcome metrics yet.
- [ ] Implement platform effectiveness KPIs: completed profiles, CVs/letters, direct/external applications, matches, interview candidates, returning candidates, and premium feature use.
- [ ] Implement premium membership KPIs and equivalent-period free/premium cohorts. Do not imply causation between membership and employment outcomes.
- [ ] Implement employer KPIs only after a safe employer/account model exists; otherwise document them as blocked and do not infer employer data from the listing’s `employerName`.
- [!] Public minimum cohort threshold is configurable through the `SystemSetting` key `impact` (`publicMinimumCount`, default 5, bounded 3–100); no admin settings UI yet.
- [ ] Define idempotent snapshot/recalculation/correction behavior if KPI snapshots are added.

## Direct Job Application & Unified Tracking — remaining implementation

### Candidate dashboard and application behavior

- [x] Candidate-side search, date filters, sorting, visible pagination, and API page value are implemented.
- [x] Candidate status filters and summary coverage include `DRAFT`, `ASSESSMENT`, and `INTERVIEW_COMPLETED`.
- [x] Reapplication behavior now matches the unique database constraint: repeated attempts return an explicit conflict until a new-attempt model/policy is implemented.
- [x] Candidate is stored as actor on initial direct/external submitted history rows.
- [x] Direct submission consent timestamp and version are persisted.
- [ ] Support optional supporting documents if required; the enum has `SUPPORTING`, but the application UI/API currently snapshots only CVs and application letters.
- [x] “No Response” is derived after 30 days without changing application/employer decision state.
- [x] External candidate-reported transitions are monotonic; regressions such as `UNDER_REVIEW` to `SUBMITTED` are rejected.

### Recruitment, offers, interviews, and notifications

- [ ] Add offer details/recording if “issue and record offers” means more than setting application status to `OFFERED`.
- [x] Upcoming-interview and withdrawal notification workflows are added to the notification/email outbox.
- [x] Candidate notification preferences now cover application updates, interviews, and reminders for both in-app and email delivery. Defaults remain enabled for backward compatibility. The additive migration has been applied to local `waliin_jobs`.
- [x] Direct applications now accept up to five additional saved CVs/letters as `SUPPORTING` document snapshots, after ownership and duplicate checks. Candidate application UI exposes the selection and existing snapshot view displays the attachments.
- [x] Interview update and upcoming notification enqueueing use stable dedupe keys for retries.
- [ ] Keep application management administrator/editor-scoped until employer organizations and vacancy ownership exist. Do not create an insecure employer role.
- [ ] Make transition policy configurable only if the product requirement truly expects administrator-configurable statuses; the current allowed-transition map is hard-coded. Preserve validation and audit history.

## Verification and tests required

The historical backend run was failing. The latest full backend suite on 2026-11-28 passed **234 tests across 24 files** against `waliin_jobs_test`. The latest isolated frontend E2E registration/email verification run passed **5/5** after reducing Playwright workers and correcting route waits/alert scoping. A concurrent run overlapping slow Prisma status checks was flaky at 3/5; an uncontended rerun passed. These results do not cover missing evidence, retention, complete KPI families, premium gates for existing tools, or employer flows.

Add focused coverage for:

- Premium grants, plan/feature entitlement, expiration, suspension/revocation, payment activation boundary, and ADMIN-only authorization.
- Employment ownership, self-report vs verified state, evidence access, duplicate claims, admin decisions, attribution, and retention.
- KPI formulas, multi-placement candidates, date boundaries, empty/zero denominators, privacy thresholds, and premium/free cohort parity.
- Direct submission, CV/letter snapshots, consent, references, duplicate/reapplication policy, external confirmation/status, candidate ownership/IDOR, and admin status transitions.
- Interview scheduling/rescheduling/confirmation, reminder delivery, notification idempotency, and existing application regressions.
- Frontend tests/E2E for candidate application flows, admin management, verification, and impact pages.

Latest gates: backend/frontend typecheck ✅; backend/frontend production build ✅; full backend tests ✅ 234/234; isolated frontend Playwright ✅ 5/5; focused ESLint passed on changed backend/frontend files before the final reporting-period label edits. A focused lint rerun after those small edits was interrupted because host processes stopped responding; full-project ESLint was not established as green.

Historical migration status (2026-11-28): additive migrations `20261128170000_application_tracking_completion`, `20261128183000_premium_access_requests`, `20261128200000_employment_outcomes`, and `20261128210000_employment_outcome_duplicate_guards` were applied to local `waliin_jobs` and isolated `waliin_jobs_test`; both were confirmed at **15/15 up to date**. On 2026-12-01, migrations `20261130120000_application_notification_preferences` and `20261201110000_application_letter_application_link` were applied to local `waliin_jobs`, now confirmed **17/17 up to date**. No reset or drop was run.

## Instructions for implementation

1. Re-read both source specifications and inspect the current worktree before editing. The repository has extensive pre-existing staged and unstaged work; do not revert or overwrite unrelated changes.
2. Implement in phases: fix premium authorization/entitlement correctness; finish premium lifecycle/gating; build employment reporting and verification; implement attribution; implement centralized KPIs and dashboards; close application-tracking gaps; test and update documentation.
3. Use additive migrations only. Never reset databases, delete volumes/data, or run production migrations.
4. Reuse existing auth, application history, CV/letter, notification outbox, AI, and admin patterns. Keep payment processing disabled without explicit provider configuration.
5. Update `IMPLEMENTATION_PLAN.md` with completed/partial/blocked states and actual validation output. Ask for clarification only when a necessary product decision cannot be safely inferred.
