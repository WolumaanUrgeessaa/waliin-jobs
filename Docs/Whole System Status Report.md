# Waliin Jobs — Whole System Status Report

**Audit date:** 2026-11-30
**Purpose:** Handoff baseline for continuing implementation without rebuilding existing systems.  
**Method:** Repository/docs inspection followed by additive implementation and validation on local `waliin_jobs` and isolated `waliin_jobs_test`; no reset/drop, production migration, external email send, or live source collection was run.

## Executive summary

Waliin Jobs is a functioning job-board and aggregation codebase with public discovery, administrator moderation, scheduled/manual ingestion, Telegram publishing, candidate accounts and career tools, and a substantial direct/external application tracker. The repository includes backend unit/integration tests and a frontend Playwright setup. Its operational runbooks describe local and deployment workflows.

The current code should be treated as **a substantial implementation in progress, not a freshly started project and not a verified release**. A broad batch of pre-existing staged, unstaged, and untracked work is present; it was preserved. Fresh validation now passes backend/frontend typechecks and production builds, all 234 backend tests, and an isolated 5/5 frontend registration/verification E2E run. The complete workflow is still incomplete in the employment, analytics, premium feature policy, and deployment areas described below.

Latest work closed the premium route guard/payment boundary, most audited application-tracking gaps, and added an employment-outcome foundation plus initial impact KPIs. The current handoff is a validated but incomplete implementation: remaining priorities are feature-policy/gating for existing career tools, private evidence and retention workflows, complete KPI families and period reporting, and full-project lint/deployment validation. Continue from these existing routes/models/services/UI; do not recreate the platform.

## Status key

- **Implemented (documented):** Code and/or tests are present, and the implementation plan records prior validation. This audit does not re-verify those historical results.
- **Implemented, verification needed:** A substantial code path is present, but current behavior is not established by the checks recorded in this report or recent changes have invalidated prior confidence.
- **Partial:** Foundation or some workflow pieces exist; significant requirements remain.
- **Not implemented:** No corresponding implementation was found in the inspected code/docs.
- **Known issue:** A defect or gap is explicitly documented or directly evident in inspected route wiring.

## System inventory and status

| Area | Status | What is present | Remaining work / limits |
|---|---|---|---|
| Repository and architecture | Implemented (documented) | One repository with independent `backend/` Express/TypeScript/Prisma service and `frontend/` Next.js app; frontend consumes the HTTP API. PostgreSQL and Redis local Compose setup. | No root npm workspace. Current deployment Compose adds app containers but deployment still needs environment-specific configuration and operational validation. |
| Public job board | Implemented (documented) | Home, searchable/filterable job directory and detail pages, categories, locations, About/Privacy/Terms/Contact, loading/error/empty states, metadata, canonical URLs, sitemap/robots, JobPosting structured data. | Search uses PostgreSQL simple-config FTS; no language-specific stemming, fuzzy search, or large-scale benchmark. Request-time pages lack ISR/CDN caching. |
| Admin and moderation | Implemented (documented), verification needed | Session login, role middleware, CSRF, dashboard, sources, imports, jobs moderation (including bulk operations), taxonomy, users, audit, Telegram, application administration. | Current new settings/premium/email-delivery surfaces need fresh authorization and workflow checks. Premium admin router is mounted under the shared ADMIN+EDITOR router without its own ADMIN-only guard (see Known issues). |
| Job ingestion | Implemented (documented) | API/RSS/Atom/CSV/manual and configuration-driven HTML adapters; robots checks; SSRF-safe fetch; normalization, dedupe suggestions, freshness/lifecycle, import runs, queue worker, scheduled source runs. | HTML does not execute JavaScript or bypass challenges. Heuristic dedupe requires human moderation. Sources remain disabled by default; permission and live connection must be checked before enabling. |
| Real source onboarding | Implemented (documented), currently disabled by policy | Ethiojobs and Ethiopian Reporter records/configuration are documented as permitted, but seeded disabled. Ezega and HaHuJobs are deferred with reasons. | Prior live collection smoke is historical (2026-10-27); re-test current sources before operational use. Do not enable automatically. |
| Telegram publishing | Implemented (documented) | Bot API client, formatting, eligibility/idempotency, retries, manual-approval default, admin configuration/history UI. Secrets are server-side. | Publishing is gated/disabled by default and depends on real bot/channel configuration. Historical tests/smoke are not a current run. |
| Candidate accounts and profiles | Implemented, verification needed | Candidate auth/profile routes and workspace; structured profile sections, completeness, preferences, photo upload UI/client, career documents, consent-gated AI support. | Recent OAuth/email-verification/auth/session changes need end-to-end validation. Profile/photo object storage and retention details should be verified against deployment configuration. |
| CVs, letters, AI and matching | Implemented foundation; more planned | CV and application-letter CRUD/tailoring, structured CV editor, rendered print-friendly CV export, application-linked letter generation, letter styles and confirmed regeneration; provider-independent Gemini/Groq service, consent, quotas/logging; explainable deterministic match evidence and on-demand vacancy recommendations. | PDF is browser print/save, not generated PDF. Advanced CV analysis is premium-gated; not every career AI feature has a finalized plan gate. Provider account billing eligibility is operator-confirmed. |
| Application tracking | Substantially implemented; remaining gaps | Direct and external workflows; references, snapshots, supporting documents, persisted direct consent, actor history, candidate filters/pagination, no-response condition, monotonic external tracking, per-user notification preferences, interview/withdrawal notifications, admin/editor review. | Detailed offer records and broader recruitment E2E coverage remain. Reapplication is disabled after terminal status until multiple attempts are modeled. |
| Email and account verification | Implemented, verification needed | New account-verification service/routes, Resend integration and email outbox/admin delivery work are present in the worktree; UI has registration, verification, OAuth callback pages and one Playwright spec. | These are recent worktree changes. Latest suite had email-outbox/settings mock failures; no test/build/E2E was run in this audit. Verify token expiry/replay, resend limits, failure recovery, OAuth state/CSRF, and actual delivery configuration. |
| Notifications | Implemented foundation | In-app/email outboxes and worker; upcoming-interview and withdrawal events; per-user preferences for application updates, interviews, and reminders; stable dedupe keys. | External delivery is not verified. |
| Premium memberships | Partial, latest checks green | Plan configuration, access request review decisions, ADMIN-only grants/suspension/cancellation/revocation, expiry worker, history/search, central feature entitlement service and candidate hub. Paid activation is blocked. | Existing AI/CV/matching services are not broadly feature-gated; no default plans/prices, limits, subscription-term history, payment provider, or full decision notification flow. |
| Employment outcomes and verification | Partial foundation | Candidate-owned report/list/edit APIs and UI; attribution from owned linked applications; duplicate guards; ADMIN review queue/history/audit; self-reports excluded from verified hire counts. | No private evidence storage/upload, actual employer identity/confirmation, retention workflow, or notification flow. |
| Waliin Impact analytics | Partial foundation | Central current-state KPI definitions/calculations, privacy-threshold public summary/page, ADMIN-only current summary/dashboard, premium-gated personal counts. | Most requested funnel, time-to-outcome, retention, platform, premium cohort and employer KPIs; trends/periods/export/filtering; threshold admin UI and snapshots are not implemented. |
| Automated tests | Present; current status green on focused requested gates | Backend Vitest/Supertest; frontend Playwright candidate registration/email verification. | Latest full backend run: **234 passed across 24 files**. Isolated frontend E2E: **5/5 passed**; an overlapping run was resource-sensitive. E2E mocks API calls and does not verify live email delivery. |
| Deployment and operations | Documented; environment-specific validation needed | Backend/frontend Dockerfiles and app Compose, env validation, health checks, reverse proxy/TLS, monitoring, backup/restore, Windows Docker and operator runbooks. | Local typechecks/builds and migrations were verified, but clean install/deployment smoke was not run. Production readiness still requires real secrets, publicly reachable API URL at build time, external DB/Redis/TLS/backups and deployment smoke checks. |

## Implemented foundation to preserve

Do not replace or duplicate these existing domains when continuing:

- Public job/taxonomy APIs and the `jobSearchService`.
- Source permissions, import-run lifecycle, adapter framework, robots checks, dedupe candidate review, and worker scheduling.
- Admin session/role/CSRF/audit patterns and moderation screens.
- Candidate ownership checks and profile, CV, letter, AI and matching services.
- Application workflow, immutable document snapshots, status history, interview/note/reminder models and notification outbox.
- Additive Prisma migration history. Both local databases now report all 15 migrations applied; no reset/drop was run.
- Existing source-onboarding, deployment, backup, monitoring, Telegram and known-limitations documentation.

## Known issues and bugs to resolve

### Resolved in the latest implementation tranche

- Premium membership management is ADMIN-only; paid activation remains unavailable without a verified provider event.
- Suspend/cancel/revoke invalidates the whitelist path; feature arrays are canonicalized; expired and inactive account status reflects effective access.
- Application tracker now aligns reapplication behavior with the unique key, records consent and initial actor, provides candidate filters/pagination, derives “No Response,” prevents external status regression, and sends deduplicated upcoming-interview/withdrawal notifications.
- The previous backend suite failures were repaired; latest full suite passes 234/234 on the isolated test DB.

### Remaining application workflow behavior

- Supporting documents are now selectable from saved candidate CVs/letters on direct applications, ownership-checked by the API, and stored as immutable `SUPPORTING` snapshots. Arbitrary file uploads remain unavailable.
- Candidate notification preferences now cover application updates, interviews, and reminders for both in-app and email delivery. Missing preferences preserve existing behavior by defaulting to enabled.
- Offer status exists, but offer details/recording may not meet the intended “issue and record offers” requirement.

### Remaining product gaps and limitations

- Employment report CRUD, attribution, basic ADMIN review and core audit/history exist. Private evidence upload/access, actual employer accounts/confirmation, retention monitoring, and notifications remain.
- Public/admin/personal impact views and a starter KPI service exist. Most funnel, time, retention, platform, premium cohort, employer, reporting-period, and export KPIs remain.
- Existing career services are not comprehensively feature-gated; default plan pricing, centralized limits, and durable membership term history remain.
- Current known limitations include no password reset or MFA/SSO, in-process rate limiting, plaintext source `integrationConfig` at rest, browser-based PDF export, no frontend component/a11y automation, and no caching/fuzzy search. Refer to `Docs/Known-Limitations.md` for the full list.

## Suggested continuation sequence

1. Add protected evidence storage and candidate edit/resubmission UX; finish verification notifications and retention follow-up.
2. Define the free/premium policy for existing career tools, then enforce each premium feature centrally without changing existing free workflows accidentally; add limits and membership term history.
3. Expand KPI definitions/calculations with periods, funnel and speed metrics, retention, platform and premium cohorts; add admin threshold configuration and verified tests.
4. Add public/admin dashboard trends and authorized filters/exports; keep employer KPIs blocked until a safe employer/account model exists.
5. Close remaining application document/offer/preference gaps and add focused application E2E coverage.

## 2026-11-30 continuation update

- Implemented optional supporting-document selection and server-side owner validation/snapshots for direct applications.
- Implemented persisted per-user notification preferences and applied them to both notification outboxes; defaults are enabled.
- The additive migration `20261130120000_application_notification_preferences` is authored but not applied: Prisma migration status/deploy against the isolated database returned a blank schema-engine error at `localhost:5433`.
- Backend production build, backend typecheck, frontend typecheck, and focused application workflow tests (21/21) passed. A full backend suite was mistakenly started against `.env` pointing at `waliin_jobs`; it was interrupted when this was discovered. Its first seed/ingestion test files reported failures, so no full-suite result is claimed for this continuation. Do not use the main DB for tests; retry only after verifying the isolated test database is reachable.

## 2026-11-30 Premium expansion continuation

- Compared the Premium Expansion plan with existing career services. The shared AI service and much of the CV Studio already exist; this tranche extends the existing workflow rather than duplicating it.
- Added candidate CV vacancy analysis, protected by the existing `advanced_cv_optimization` entitlement. It reports heuristic keyword coverage, missing terms/sections, and factual-review guidance without sending the CV to an external AI provider.
- Added unit coverage for the analysis and reused entitlement behavior. Career document/premium tests passed 11/11, backend and frontend typechecks passed, backend production build passed, and `git diff --check` passed.
- Frontend production build compiled and generated all pages, but exited with Next.js `SecurityFatalError` stating the installed Next.js version is affected by a known security vulnerability. A dependency security upgrade is recommended; it was not run as part of this feature implementation.

## 2026-12-01 CV Studio continuation

- The active CV editor now allows the candidate to choose the professional summary or one saved work-experience description for an AI suggestion. The returned suggestion is only applied to the editable draft; persistence still requires the candidate to save.
- Reuses the existing CV suggestion endpoint and therefore retains candidate ownership checks, explicit external AI consent, daily/request limits, usage logging, and prompts that forbid adding factual claims.
- Saved CV snapshots now render as print-ready HTML with profile contact details, role and education metadata, date ranges, template styling and A4 print layout. Both the CV list and editor preview buttons use this renderer, so print-to-PDF no longer prints raw JSON.
- Vacancy analysis now uses exact whole-term matches and reports vacancy-title terms separately from description terms. A CV checklist reports headline, summary, skills, experience-description, education, and email checks; it also shows section counts and flags duplicate skills. Its copy discloses the heuristic and asks candidates to use only verifiable claims and metrics.
- CV editing now presents structured inputs for candidate details plus skills, work experience, education, certifications, projects, achievements, and languages. Add/remove controls are available per section; unknown snapshot fields remain preserved, and an advanced JSON editor remains available. CV preview uses saved content, with a reminder to save edits first.
- C2 application letters support formal, warm, and concise deterministic wording. Candidates can edit/save the result, request existing consent-gated AI suggestions, and regenerate with an explicit confirmation because regeneration replaces the saved letter. From an application detail page, candidates can open letter generation with that owned application preselected; generated letters store an optional application relation. The backend rejects another candidate’s application and rejects a vacancy/application mismatch.
- C3 job matching now reports its scoring weights and structured evidence across skills, work history, education and certifications, plus missing vacancy terms and candidate-review recommendations. The career workspace can fetch the top five active approved un-applied vacancies, display their reasons, and link to job detail pages. Candidate-owned profile matching remains deterministic and disclaims hiring guarantees.
- The earlier Next.js build warning has been resolved in this active checkout through the isolated 16.4.6 security upgrade. After merging that upgrade, active-checkout frontend typecheck, lint and production build passed (34 generated routes). Latest focused profile integration tests passed **10/10** and career-document tests passed **9/9**; backend/frontend typechecks passed for the C3 service/UI changes (the final additional endpoint assertion was then covered by the passing integration run). The additive application-link migration and the previously pending notification-preferences migration were applied to local `waliin_jobs`; Prisma reports **17/17 migrations up to date**. No reset/drop was run. A full backend run before these increments reported 199 passed, 33 skipped, and 4 failing files (`admin`, `security`, `seed`, `telegram`) due to login/fixture failures and an empty UUID in test cleanup. Focused ESLint stalled and was interrupted. `git diff --check` reports CRLF trailing-space noise throughout the pre-existing staged diff, so it could not isolate this change. For this review session, `/health/live` returned HTTP 200 and `/career` returned HTTP 200 after Next.js finished its initial compilation; both dev servers remain started.
6. Run full-project ESLint and deployment smoke in a configured local/staging environment; update operational docs with results.

## Validation record and limits

- Source/docs and current worktree were reviewed on 2026-11-28. The worktree contains extensive pre-existing staged/unstaged changes and was preserved.
- **Backend:** `npm run typecheck` ✅; `npm run build` ✅; full `npm test` ✅ **234 passed across 24 files** on `waliin_jobs_test`; focused ESLint passed before the final reporting-period field change. The earlier three email-outbox failures were fixed by adding the missing settings mock.
- **Frontend:** `npm run typecheck` ✅; production `npm run build` ✅ (34 routes); focused ESLint passed before the final reporting-period label edits; isolated `npm run test:e2e:prebuilt` ✅ **5/5**. A run overlapped by Prisma status checks was flaky, then the standalone rerun passed. E2E API calls are mocked, so delivery/live API behavior remains untested.
- **Migrations/database:** Prisma schema validates. Four new additive migrations applied to both `localhost:5433/waliin_jobs` and `waliin_jobs_test`; each database reports **15 migrations found, schema up to date**. No database reset/drop was run. Existing development rows were retained; earlier test runs had created/updated seed fixtures there before isolation was established.
- Full-project ESLint was not established as green during this pass; focused lint on modified files completed without errors. No external email delivery, live source collection, or deployment smoke was exercised.
- The existing `Docs/Features Plan/Consolidated Feature Gap Report.md` remains the detailed gap report for application tracking and Premium/Impact requirements. This report broadens that scope to the entire platform and should be read alongside it.

## Key files for continuation

- `IMPLEMENTATION_PLAN.md` — phase history and implementation tracking.
- `Docs/Features Plan/Consolidated Feature Gap Report.md` — specific Premium/Impact and application gaps/priorities.
- `Docs/Known-Limitations.md` — accepted current limitations.
- `backend/prisma/schema.prisma` and `backend/prisma/migrations/` — data model and migration history.
- `backend/src/routes/` and `backend/src/services/` — APIs and domain workflows.
- `backend/tests/` and `frontend/e2e/` — existing automated coverage.
- `Docs/Deployment-Smoke-Checklist.md` — deployment validation procedure.
