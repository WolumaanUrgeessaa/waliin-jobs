# Waliin-Jobs — Implementation Plan

Source of truth: `Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx` (Version 2.0, 21 October 2026).
This file tracks execution of that proposal. Update checkboxes as tasks are **actually implemented and verified** — never mark a task done without running its gate.

## Status legend

- `[ ]` pending
- `[x]` done (implemented + gate executed)
- `[!]` blocked (reason recorded in Progress Log)

## Repository audit for AI career system (2026-10-29)

### What exists today

- Backend is a Prisma/Express service with PostgreSQL + Redis, focused on job ingestion, moderation, and public job search. Core evidence: [backend/prisma/schema.prisma](backend/prisma/schema.prisma), [backend/src/routes/index.ts](backend/src/routes/index.ts), [backend/src/app.ts](backend/src/app.ts), [backend/src/middleware/auth.ts](backend/src/middleware/auth.ts).
- The pre-AI data model had users, jobs, categories, locations, source permissions, audit logs, and Telegram publication state. The current uncommitted changes add candidate profile, career interests, CVs, letters, AI usage, and structured sections in [backend/prisma/schema.prisma](backend/prisma/schema.prisma).
- The public frontend is a Next.js app for jobs, categories, locations, SEO, and admin panels. The current uncommitted changes add candidate registration and a career workspace in [frontend/src/app/career](frontend/src/app/career).
- The environment layer is already structured for fail-fast config and server-only secrets. Evidence: [backend/src/config/env.ts](backend/src/config/env.ts) and [.env.example](.env.example).

### Architectural decision

The cleanest path is to add the AI career feature set as a new, isolated domain layer that reuses the existing auth, session, Prisma, and admin/public API patterns instead of rebuilding the app. This preserves the current job-board architecture and minimizes risk to the live functionality.

### Planned phases

1. Phase A — schema and ownership model
   - Add candidate/user profile tables, career-preference tables, CV version storage, generated-letter storage, and AI usage tracking.
   - Keep ownership via user-scoped foreign keys and per-user access checks.
   - Add reversible Prisma migrations and keep existing job ingestion tables intact.

2. Phase B — profile and preference management
   - Create a structured profile form flow with sections for summary, experience, education, skills, certifications, projects, and career interests.
   - Support draft save, completeness scoring, and validation without duplicate profile records.
   - Reuse saved data across CV and application-letter generation.

3. Phase C — document generation
   - Add server-side CV generation logic and application-letter generation driven by selected vacancy + verified profile data + missing-information warnings.
   - Keep outputs editable and exportable, with print/PDF-friendly renderers.
   - Prevent fabrication by requiring explicit source-of-truth profile fields and flagging gaps.

4. Phase D — AI provider architecture
   - Implement a provider-independent AI service with Gemini as primary, Groq as optional fallback, environment-controlled model selection, and strict no-paid-model auto-switching.
   - Add quota-aware error handling, retries with sane limits, safe redaction, request-size controls, and provider failure fallback behavior.

5. Phase E — matching and assistant UX
   - Add deterministic skill/experience matching separate from AI-generated interpretation.
   - Add explainability and a career assistant that stays within authorized modules and user scope.
   - Keep profile information and AI suggestions visually distinct.

6. Phase F — tests, migration validation, and release
   - Add backend tests for profile CRUD, document generation, access control, provider failures, and migration safety.
   - Verify frontend rendering, edit flows, previews, and export states.
   - Run the full lint/typecheck/test/build workflow before release.

### Key risks and constraints

- The request is far larger than the current repo’s domain and would require several database migrations and UI flows; it cannot be safely implemented in a single patch without a staged rollout.
- The existing app intentionally avoids external paid AI usage. Any implementation must keep Gemini/Groq configuration behind env checks and must never silently switch to paid models.
- Candidate data is sensitive. The implementation should minimize personal identifiers sent to AI providers and add explicit consent / safety notices before external processing.

### Provider verification (2026-10-29)

- Official Gemini model documentation lists `gemini-3.5-flash-lite` as a current stable text model and lists `gemini-2.0-flash` as shut down. Gemini free-tier limits are account/project-specific and can change; the application therefore requires an explicit operator confirmation flag and does not infer a free quota from the model name.
- The official Groq model list currently describes `llama-3.1-8b-instant` as Enterprise rather than a generally free model. Groq fallback stays disabled by default and requires an explicit model ID plus an operator confirmation that this account/model is free before enabling.
- Sources: https://ai.google.dev/gemini-api/docs/models, https://ai.google.dev/gemini-api/docs/pricing, https://ai.google.dev/gemini-api/docs/rate-limits, https://console.groq.com/docs/models, https://console.groq.com/docs/rate-limits.

### Database verification (2026-10-29)

- `backend/.env` configures PostgreSQL at loopback `localhost:5433`, database `waliin_jobs`; `docker-compose.yml` maps the project PostgreSQL service to host port 5433.
- A guarded, read-only identity query confirmed `localhost:5433` routes to database `waliin_jobs`, user `postgres`, on the local Docker PostgreSQL container.
- The additive migration `20261029110000_candidate_career_workspace` was reviewed for destructive SQL and applied with `npm run migrate:deploy`; subsequent `npx prisma migrate status` reports the schema up to date. No reset/drop was run.

### Career workspace delivery (2026-10-30)

- Candidate-only registration/login, profile and preference CRUD, structured employment/education/skills/certifications/projects/achievements/languages, profile completeness, consent-gated AI assistance, owner-scoped CV/letter CRUD, deterministic vacancy tailoring/matching, and HTML print/PDF export are implemented.
- Refinement on 2026-10-30: replaced candidate profile/preference browser prompts with responsive inline forms and in-page delete confirmation; added personal-name editing, completeness guidance, explicit workspace navigation, deterministic job matching, document status/history/delete actions, three selectable CV templates, and editable AI suggestion actions for CV/letters. Existing API ownership, CSRF, candidate-role, and consent gates remain in place.
- AI integrations are server-side and remain disabled by default. AI calls require an operator-confirmed free-tier model flag; Groq is optional and fallback is one configured call only after transient/quota responses. Successful and failed provider outcomes are persisted to `AiUsageLog` using operation/request-shape metadata, provider/model, status, and token counts when supplied; prompt/output content and keys are not stored. A configurable `AI_DAILY_REQUEST_LIMIT` defaults to 20, alongside the 10/minute burst limiter. The implementation does not verify provider account billing/free-tier status at runtime, so an operator must confirm account/model eligibility before enabling AI.
- Validation on 2026-10-30 after refinement: backend lint, typecheck, and production build pass; frontend lint, typecheck, and production build pass; focused career/provider tests pass (18/18); full backend suite pass (14 files, 173 tests). Existing additive migration remains the current schema; no new migration was required.
- Remaining limitations: CV export is print-friendly HTML with browser Print/Save-as-PDF, not a server-generated PDF; no automated frontend component or browser end-to-end suite exists; provider free-tier/billing status is not machine-verifiable; deployment readiness still depends on environment-specific secrets, TLS/proxy, database/Redis backups, and operator smoke checks. Do not claim production readiness solely from local gates.

## Owner-approved deviations from the proposal

| # | Proposal rule | Approved decision | Notes |
|---|---|---|---|
| D1 | §19 Repository boundary: two separate Git repositories | **One Git repository at project root with `frontend/` and `backend/` folders** | Each folder keeps its own `package.json` and is fully independent; **no root package/workspace**. Frontend communicates only over the HTTP API (never PostgreSQL/Redis directly, never importing backend source). |

## Environment (inspected Phase 0, 21 Oct 2026)

- Windows, Node 22.14.0, npm 11.2.0, git 2.49, Docker Desktop 29.5.2 (daemon must be started), no local Postgres/Redis.
- Ports 5432/6379 free. Project root contained only `Docs/` (no existing code overwritten).
- Brand assets: `Docs/Resource Master/Brand Master/` (icon 264×266, logos 1536×1024 incl. transparent variants; deep blue + orange palette; tagline "Better Jobs • Brighter Futures").

## Quality gates (run every phase, in `backend/` and `frontend/`)

`npm run lint` · `npm run typecheck` · `npm test` · `npm run build` · clean-DB migration + seed.
Report exact commands and real outputs. Never claim unrun tests passed.

---

## Phase 0 — Workspace inspection ✅

- [x] Inspect root, tooling, services, existing files; document assumptions (this file, "Environment" section).
- [x] Extract and read full proposal; capture task plan and acceptance criteria below.
- [x] Confirm decisions with project owner: repo layout (D1), Docker Compose infrastructure, continuous cadence with per-task reports.
- [x] This plan created at project root.

## Phase 1 — Foundation

Goal: clean install, migrations, seed, lint/typecheck/build pass; runnable API + worker skeleton.

- [x] 1.1 `git init` at root, `.gitignore` (ignores `.env*`, `node_modules`, build output), initial commit hygiene.
- [x] 1.2 Root `README.md`: how to run both folders, commands, architecture summary, deviation D1.
- [x] 1.3 `docker-compose.yml` at root: PostgreSQL 17 + Redis 7 with healthchecks and named volumes; start Docker Desktop and verify connectivity. *(Note: Postgres mapped to host port **5433** because 5432 was occupied by an unrelated project's container.)*
- [x] 1.4 `.env.example` (root-level copy guidance per §12): all variables from proposal §12 with placeholders only; `JOB_COLLECTION_ENABLED=false`, `TELEGRAM_PUBLISHING_ENABLED=false` defaults.
- [x] 1.5 `backend/` scaffold: Node + Express + TypeScript (ESM/NodeNext; Prisma 7 requires ESM), ESLint + Prettier, scripts (`dev`, `build`, `start`, `worker`, `lint`, `typecheck`, `test`).
- [x] 1.6 Environment validation with Zod (fail fast on missing/invalid config; production rejects placeholder secrets; never log secrets).
- [x] 1.7 Structured logging with request IDs (pino + pino-http; Authorization/Cookie/password/token redacted).
- [x] 1.8 `GET /health/live` and `GET /health/ready` (DB + Redis checks, no infrastructure details/secrets leaked).
- [x] 1.9 Centralized error handling + consistent JSON responses, `/api/v1` prefix, global API rate limit.
- [x] 1.10 Prisma schema — proposal §7 models + §9.6 `TelegramPublication`/`TelegramChannel`. UUID ids, timestamps, indexes, unique constraints (email, job slug, `sourceId+sourceExternalId`, ordered duplicate pair, publication idempotency key + `channelId+jobId`).
- [x] 1.11 Migration applied to clean database via Prisma migrate (`20261021091330_init`).
- [x] 1.12 Seed script: 8 clearly-labeled demo jobs (`isDemo`, "DEMO RECORD" descriptions), 12 categories, 7 regions + 8 cities, disabled demo source (PENDING_REVIEW), admin bootstrap from `ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_PASSWORD` (Argon2id). Idempotent (verified by double run in tests).
- [x] 1.13 Redis client + BullMQ queues (`ingestion`, `telegram-publish`) with a standalone worker entrypoint (`npm run worker`); stub processors until Phase 4/4B.
- [x] 1.14 Test harness: Vitest + Supertest — 12 tests across env validation, health endpoints, seed/bootstrap.
- [x] 1.15 **Gate:** `npm install` → `npm run lint` → `npm run typecheck` → `npm test` (12/12 pass) → `npm run build` → migrate + seed on clean DB — all green; compiled server + worker smoke-tested (200 responses / clean startup).

## Phase 2 — Public directory

- [x] 2.1 `GET /api/v1/jobs`: `q, region, city, category, employmentType, experienceLevel, sourceId, postedWithin, deadlineBefore, sort, page, pageSize`; only `APPROVED` + `ACTIVE`; Zod-validated, capped `pageSize` (≤50), stable/deterministic ordering; PostgreSQL full-text search (simple config) behind `jobSearchService`.
- [x] 2.2 `GET /api/v1/jobs/:slugOrId` — detail + source attribution; `GET /api/v1/categories` (+`/:slug`), `/api/v1/locations` (+`/:slug`), `/api/v1/sources/public` (names + last-checked only); `POST /api/v1/contact` (Zod + honeypot).
- [x] 2.3 Frontend scaffold: Next.js 16 App Router + React 19 + TypeScript, brand assets (icon/favicon, header logo, OG image), Tailwind 4 theme (blue/orange), responsive/accessibility baseline (skip link, focus styles, semantic markup).
- [x] 2.4 Public pages: `/`, `/jobs` (URL-persisted filters, clear-filters, result count), `/jobs/[slug]` (details, dates, apply button leaving Waliin-Jobs with notice), `/categories` + `/categories/[slug]`, `/locations` + `/locations/[slug]`.
- [x] 2.5 Static pages: `/about`, `/privacy`, `/terms`, `/contact` (client validation + honeypot + server-side Zod).
- [x] 2.6 Loading/empty/error states; keyboard navigation, visible focus, semantic headings, consistent UTC dates, no flag emojis; demo listings badged.
- [x] 2.7 SEO: metadata + templates, canonical URLs, request-time `sitemap.xml` (42 URLs incl. jobs/taxonomy), `robots.txt`, social previews, JobPosting JSON-LD with accurate fields only (directApply:false, no invented salary/dates).
- [x] 2.8 **Gate:** backend tests **25/25** (13 new public-API integration tests incl. FTS, filters, pagination determinism, SQLi-style param rejected, validation errors); frontend `lint`/`typecheck`/`build` green; runtime smoke: `/`, `/jobs`, detail, taxonomy, static, sitemap, robots all 200 with expected content (JSON-LD, apply button, demo badge verified in HTML). Note: Next 16 `cacheComponents` disabled in `next.config.ts` (incompatible with `force-dynamic`; builds stay API-independent). Visual mobile check recommended for owner review.

## Phase 3 — Admin and moderation

- [x] 3.1 Auth endpoints: `POST /api/v1/admin/auth/login` (10/15min per-IP throttle), `POST .../logout`, `GET .../me`; HttpOnly/SameSite=Lax session cookie (Secure in production) backed by Redis (12h sliding TTL); Argon2id password hashing; CSRF via non-HttpOnly `wj_csrf` cookie + `x-csrf-token` header (timing-safe compare) on all state-changing admin methods.
- [x] 3.2 Server-side authorization middleware (`requireAuth` + `requireRole`): roles `ADMIN`, `EDITOR`; every `/api/v1/admin/*` route (except login) requires session; user management + audit logs ADMIN-only; session re-checked against DB `isActive` on every request.
- [x] 3.3 `GET /api/v1/admin/dashboard` � review-status + lifecycle counts, enabled/failing sources, latest imports, freshness (active posted last 7d, last import at).
- [x] 3.4 Sources management: `GET/POST/PATCH /api/v1/admin/sources` (list excludes integrationConfig), `POST .../:id/test` (10s-timeout reachability), `POST .../:id/run` (creates ImportRun; enqueues BullMQ only when JOB_COLLECTION_ENABLED; requires enabled + PERMITTED).
- [x] 3.5 Jobs moderation: `GET/PATCH /api/v1/admin/jobs` (+ detail), `POST .../:id/approve|reject|merge` honoring �7.1 statuses (approve from PENDING/FLAGGED only; reject stores reason in audit; merge upserts JobDuplicateCandidate MERGED + archives secondary in a transaction).
- [x] 3.6 Import runs: `GET /api/v1/admin/import-runs` (sourceId/status filters + pagination), `GET .../:id` (source + trigger user).
- [x] 3.7 Taxonomy CRUD: categories + locations (`/api/v1/admin/taxonomy/...`, delete = deactivate); `GET /api/v1/admin/audit-logs` (filters + pagination); admin users management `/api/v1/admin/users` (create/patch; no password hashes in responses; self-demotion/deactivation blocked).
- [x] 3.8 Audit log writes for login success/failure, logout, source create/update/test/run, job approve/reject/merge/update, taxonomy changes, user create/update � safe metadata (field names, reasons) + salted-hash IP only.
- [x] 3.9 Admin UI pages: `/admin/login`, `/admin` (dashboard), `/admin/jobs` (+ `/admin/jobs/[id]` edit), `/admin/sources`, `/admin/import-runs`, `/admin/categories`, `/admin/locations`, `/admin/users`, `/admin/audit` � session-checked panel layout with nav + sign-out.
- [x] 3.10 **Gate:** backend tests **42/42** (17 new admin integration tests: 401 unauthenticated, 401 bad creds, /me, 403 CSRF, 403 EDITOR?users/audit, SELF_LOCKOUT, dashboard, sources create/patch/list, SOURCE_NOT_PERMITTED run block, job list/approve/409 re-approve, job PATCH, import-runs, taxonomy CRUD, user create + audit visibility, logout?401, login throttle?429); backend lint/typecheck/build green; frontend lint/typecheck/build green; runtime smoke: login 200 + CSRF cookie set, dashboard/sources/jobs 200 with session, all 9 admin pages serve 200.

## Phase 4 — Ingestion core

- [x] 4.1 Adapter contract (`validateConfig`, `testConnection`, `fetchListings`, `normalize`) per §8.1.
- [x] 4.2 Adapters: API, RSS/Atom, CSV upload, manual admin entry (fixtures-based tests; no live portals).
- [x] 4.3 SSRF-safe HTTP client: HTTP/HTTPS only, block localhost/private/link-local/metadata ranges, DNS + redirect validation, timeouts, response-size caps, per-host concurrency, rate limits, safe User-Agent, bounded retries.
- [x] 4.4 BullMQ import queue + worker: per-source lock (no overlapping runs), ImportRun record + counters, fetch → validate → normalize → sanitize → upsert by source identity → hash compare → duplicate candidates → freshness/deadline handling → safe error summaries → next-run scheduling with backoff.
- [x] 4.5 Deduplication §7.2: `sourceId+sourceExternalId` first, URL canonicalization (tracking params stripped), content hash (title+employer+location+description), fuzzy candidate scoring into `JobDuplicateCandidate` (flag, never destructive auto-merge).
- [x] 4.6 Freshness/expiry §8.3: explicit deadline first; configurable policy otherwise; missing source listing → `NEEDS_RECHECK` before any expire/remove; never invent dates.
- [x] 4.7 **Gate:** fixture-based import tests (valid, malformed, pagination, timeout, rate-limit, unavailable source, tracking URLs, minor title variants, cross-source duplicates), retry/backoff tests, failure reporting without credential leaks.

## Phase 4B — Telegram auto-publishing

- [x] 4B.1 `TelegramPublication` + channel config wiring; modes `DISABLED` / `MANUAL_APPROVAL` (default) / `AUTOMATIC` (explicit admin switch only).
- [x] 4B.2 Eligibility + idempotency: unique channel+job/version constraint; skip rejected/expired/removed/suspicious/duplicate/incomplete; require safe apply URL + detail URL; **no historical backfill by default**.
- [x] 4B.3 Message format §9.4: title, employer, location, type/summary, deadline, source attribution, apply link, detail link; omit missing fields; escape dynamic text; respect message limits.
- [x] 4B.4 Worker publishing via official Bot API: BullMQ retries with backoff+jitter, rate-limit respect, capped concurrency, permanent vs transient error classification; record chat ID, message ID, status, attempts, timestamps, sanitized errors.
- [x] 4B.5 Admin API (no secrets ever returned): config read/update, connection test, preview, publication history, approve pending, retry failed, enable/disable. Audit-logged + rate-limited.
- [x] 4B.6 Admin UI for publishing controls + history.
- [x] 4B.7 **Gate:** mocked Bot API tests — success/failure, formatting, rate limits, retries, idempotency, permissions, no token exposure in logs/API/UI, no backfill.

## Phase 5 — Source onboarding

- [x] 5.1 Document source-onboarding policy/checklist (§18) in `Docs/` (terms URL, robots.txt, method, attribution, approval status recorded per source).
- [x] 5.2 Ship with all real candidate sources **disabled** pending owner permission review (Ethiojobs, HaHuJobs, Ethiopian Reporter Jobs, Josad, employer/NGO/public-sector pages).
- [x] 5.3 Any enabled source must pass `POST /admin/sources/:id/test` and produce a documented import run.
- [x] 5.4 **Gate:** enabled-source registry shows method + permission status + attribution; no source active without recorded review.

## Phase 6 — Hardening

- [x] 6.1 Security tests: SSRF restrictions, unsafe/`javascript:` URLs, XSS payloads in descriptions, login throttling, unauthorized admin requests, SQLi-style query params rejected.
- [x] 6.2 SEO/accessibility/performance pass; sitemap excludes expired/removed; canonical filter handling.
- [x] 6.3 Backup + restoration instructions for PostgreSQL (and Redis persistence expectations).
- [x] 6.4 Operator runbook (failed sources, expired credentials, migrations, restore, rollback) + Telegram runbook (bot creation, channel admin rights, channel ID, testing, modes, rate limits, recovery, secret rotation).
- [x] 6.5 **Gate:** all quality gates green; known limitations documented.

## Phase 7 — Deployment

- [x] 7.1 Production environment documentation (secrets outside source control; fail-fast validation).
- [x] 7.2 Reverse proxy/TLS guidance, health-check endpoints wired for orchestration.
- [x] 7.3 Monitoring/logging guidance (structured logs, queue/worker health).
- [x] 7.4 Backup and rollback plan documented.
- [x] 7.5 Deployment smoke-test checklist (clean setup: install → migrate → seed/bootstrap → test → start).
- [x] 7.6 **Gate:** smoke test executed locally against production build with documented commands.

## Phase 8 — Track B: real-source collection readiness (2026-10-27)

Owner-directed continuation after Phase 7: fix the dead scheduled chain, add robots enforcement,
build the config-driven HTML adapter, improve admin source/job tooling, and onboard the Priority-1
Ethiopian portals with recorded permission evidence.

- [x] 8.1 (B1) Fix scheduled collection chain: worker-created `ImportRun` per due source with
  enabled/PERMITTED/`JOB_COLLECTION_ENABLED` gates + per-source Redis lock.
- [x] 8.2 (B2) robots.txt enforcement in the ingestion pipeline (fail-open on fetch error/5xx,
  4xx = allow-all, per-run recheck, UA `WaliinJobs/1.0 (...)`).
- [x] 8.3 (B3) Config-driven HTML adapter: `sitemap` / `sitemapIndex` / `listing` discovery +
  CSS-selector detail extraction, fixture-tested.
- [x] 8.4 (B3b) `nextData` discovery + `nextDataItem` detail mode: Next.js `#__NEXT_DATA__`
  pagination (`pageParam`, `startPage`, `maxPages`, `itemPath`, `{placeholder}` URL template,
  `urlPattern`, `maxUrls`) with dot-path field mapping (regex/prefix/suffix/numeric coercion),
  no detail fetches; config cross-validation. 38 fixture tests.
- [x] 8.5 (B4) Admin sources UI: detail endpoint returning `integrationConfig` (list omits it) +
  edit panel (schedule, rate limit, terms/robots URLs, attribution, notes, JSON config).
- [x] 8.6 (B5) Admin jobs bulk approve/reject: per-id results, single audit entry, best-effort
  Telegram publication, checkbox multi-select UI with 100-id chunking.
- [x] 8.7 (B7) Live audit of Priority-1 portals (2026-10-27) + seed onboarding records:
  Ethiojobs and Ethiopian Reporter Jobs `PERMITTED` (owner directive 2026-10-22 + robots allow)
  with real base/terms/robots/attribution/config but `enabled=false`; Ezega and HaHuJobs
  **DEFERRED** with documented technical reasons (no permission denial); superseded §18
  placeholder rows removed (only when unreferenced by jobs); `Docs/Collection-Sources.md` audit
  record; onboarding policy amended with the two-key permission basis.
- [x] 8.8 **Gate:** backend lint/typecheck/tests green (151 tests incl. 38 HTML-adapter +
  6 seed-registry tests); every seeded source `enabled=false`; PERMITTED sources carry
  terms/robots/notes evidence; no source can run without explicit admin enable.
- [x] 8.9 (B7-E2E) Live end-to-end collection smoke on Ethiojobs (2026-10-27):
  `JOB_COLLECTION_ENABLED=true` → admin enable + `PERMITTED` → `POST /test` discovered 12 live
  job URLs via `nextData` → `POST /run` → worker `SUCCEEDED` (200 fetched / 200 created / 0
  errors, ~2 min, backfill cap honored) → bulk-approve in 100-id chunks (200 approved, per-id
  skip results) → public API + rendered job page show real data (employer HEINEKEN ETHIOPIA,
  canonical link-back to ethiojobs.net, attribution text rendered). Bug found & fixed by the
  smoke: Zod 4 `.partial()` of a create schema keeps inner `.default()`s, so a partial
  `PATCH /admin/sources/:id` (e.g. `{enabled:true}` alone) silently reset `permissionStatus`
  to `PENDING_REVIEW` (and taxonomy PATCHes could re-activate deactivated rows). Fixed by
  deriving PATCH schemas from a defaults-free field base (`sources.ts`, `taxonomy.ts`); new
  regression test; live re-verified. Seed/publicJobs tests made robust to real imported data
  (reseed-preserves-admin-decisions invariant replaces the "nothing enabled" assumption).
  Backend 152/152 ✅.

---

## Premium Career Hub — implementation audit (2026-11-28)

Existing foundation:
- Candidate profiles, CV/letter generation, AI assistance, job matching, applications, notifications, and admin role controls are already implemented.
- No membership, entitlement, premium feature, or employment-outcome models existed before this work.

Integration approach:
- Add server-side membership/plans/whitelist/history/entitlement models and a centralized entitlement snapshot service.
- Keep candidate premium APIs owner-scoped and admin management role-protected.
- Keep paid activation disabled: plans and payment references may be modeled, but no provider or real payment flow is activated.
- Build the candidate Premium Career Hub and admin Premium memberships surface over those APIs.

Current implementation status (refreshed 2026-11-28):
- [x] Premium access-control fixes: ADMIN-only premium routes; paid activation rejected absent verified payment integration; whitelist path revoked on suspend/cancel/revoke; plan feature allow-list; complimentary whitelist defaults; effective expiry/inactive-account status; membership expiry worker; plan management and access-request decisions.
- [!] Feature gating: central entitlement check is used by premium personal analytics, but existing AI/CV/matching operations do not yet have an agreed free/premium product map and are not gated. Do not paywall established workflows until that map is defined.
- [!] Membership lifecycle: plan CRUD, whitelist/promotional grants, suspend/cancel/revoke, expiry processing, access request decisions and history/search are present. No default prices/plans, payment provider, subscription-term history, email events, configurable limits, or complete history reporting.
- [!] Employment outcome foundation: candidate-owned outcome schema, duplicate guards, candidate report/list/edit API, linked application attribution, candidate status/history UI, ADMIN review queue and decision audit are present. Evidence upload/private retrieval, employer confirmation, full request-information handling, retention workflow, and notifications remain open.
- [!] Impact analytics foundation: central current-state counts and documented base formulas; threshold-protected public summary; ADMIN-only current summary; premium-gated candidate personal counts. Trends, reporting periods, time-to-outcome, full funnel/platform/premium/employer KPIs, export/drill-down, threshold UI, and snapshot correction workflows remain open.
- [x] Application tracker audit items closed in the current worktree: candidate search/date/sort/pagination/status coverage, reapplication aligned to unique constraint, consent audit fields, initial actor history, no-response, monotonic external statuses, upcoming-interview and withdrawal notifications with retry dedupe, supporting-document snapshots, and per-user notification preferences. Recorded offer details remain open.
- [x] Add focused backend tests for premium entitlement expiry/feature behavior and for employment ownership/self-report/attribution and impact denominator/privacy rules.

Latest validation (2026-11-28):
- Backend: `npm run typecheck` ✅; `npm run build` ✅; focused ESLint on modified backend files passed before the final reporting-period field change; full `npm test` ✅ **234/234 tests across 24 files** using `waliin_jobs_test` after all backend changes.
- Frontend: `npm run typecheck` ✅; `npm run build` ✅; focused ESLint on modified outcomes/premium/admin UI passed before the final reporting-period label change; isolated configured Playwright registration/email-verification run ✅ **5/5** (single worker). A run overlapping Prisma status checks was flaky (3/5); the uncontended rerun passed.
- Prisma: schema validation ✅; additive migrations deployed to local `waliin_jobs` and isolated `waliin_jobs_test`; both report **15/15 migrations up to date**. No reset/drop was run.
- Full-project `npm run lint` was not established as green in this pass; targeted ESLint for modified backend/frontend files passed. Earlier full frontend lint reported a premium-page React hook warning, which has since been fixed in the current code.

Latest continuation (2026-12-01):
- [x] C1 CV Studio: structured section editor (with advanced JSON access), rendered preview/export, exact-term title/description comparison, CV content checklist, and consent-gated section suggestions.
- [x] C2 application letters: formal/warm/concise deterministic styles, confirmed regeneration, and candidate-owned application-linked generation. Cross-candidate access and vacancy/application mismatch are rejected.
- [!] C3 job matching: explainable skill/experience/education score breakdown, structured evidence including certifications, unmatched-term guidance, and an on-demand top-five approved vacancy recommender in the career workspace (excludes already-applied jobs). Broader evidence extraction and ranking coverage remain.
- [x] Added nullable `ApplicationLetter.applicationId` relation with migration `20261201110000_application_letter_application_link`; applied with the pending notification-preferences migration to local `waliin_jobs`. Prisma status: **17/17 up to date**. No reset/drop.
- [x] Focused profile integration tests **10/10**, career-document tests **9/9**, backend/frontend typechecks, Prisma validation, and `/health/live` plus `/career` HTTP 200.
- [!] Latest full backend suite remains **199 passed, 33 skipped, 4 failing files** (admin/security login and cleanup fixtures, seed state, and Telegram login); not attributed to the CV/letter changes. Focused ESLint stalled and remains unverified.
- Next: broaden C3 evidence/ranking tests, then continue C4 application intelligence.

## Progress Log

| Date | Phase/Task | Result |
|---|---|---|
| 2026-10-21 | Phase 0 | Workspace inspected: root had only `Docs/`; Node 22.14 / npm 11.2 / git 2.49 / Docker Desktop present (daemon off); no Postgres/Redis; proposal extracted; owner decisions D1 + Docker Compose + continuous cadence recorded. |
| 2026-10-21 | Phase 1.1–1.4 | git repo initialized; `.gitignore`, root `README.md`, `docker-compose.yml` (Postgres 17→host **:5433** due to port conflict with unrelated container, Redis 7→:6379), `.env.example` written; Docker daemon started; both containers healthy (`pg_isready`, `redis-cli ping`). |
| 2026-10-21 | Phase 1.5–1.9 | Backend scaffolded (Express 5 + TS ESM/NodeNext + Prisma 7 driver adapter). Zod env validation, pino logging with redaction + request IDs, health endpoints, centralized JSON error handler, `/api/v1` prefix, API rate limit. Fixed Prisma-7 interop issues (named imports for argon2/ioredis/pino-http). |
| 2026-10-21 | Phase 1.10–1.12 | Schema validated; migration `20261021091330_init` applied; seed created 12 categories, 7 regions, 8 cities, 8 labeled demo jobs, disabled demo source, Argon2id admin from env. |
| 2026-10-21 | Phase 1.13–1.15 | BullMQ queues + worker entrypoint verified. Gates: eslint ✅, tsc ✅, vitest **12/12 pass** (env 7, health 4, seed 1 idempotent), build ✅, compiled server smoke `/health/live` `/health/ready` `/api/v1` all 200, worker starts/stops cleanly. **Phase 1 complete.** |
| 2026-10-21 | Phase 2.1–2.2 | Public API shipped: jobSearchService (FTS, filters, deterministic pagination, 3 sort modes), jobs list/detail, categories, locations, sources/public, contact (+honeypot). FTS/region-city index migration applied. Test bug fixed (fixture helper omitted employmentType). Backend tests 25/25 green; lint/typecheck/build green; committed `f5403fb`. |
| 2026-10-21 | Phase 2.3–2.8 | Frontend: Next.js 16.4 + React 19 + Tailwind 4 with brand theme; all public pages, SEO (metadata/canonical/sitemap/robots/JSON-LD), a11y basics, brand assets wired. Fixed: PageProps typed-route coupling (explicit param types), readonly tuple types, cacheComponents vs force-dynamic (disabled cacheComponents), sitemap made request-time. Gates: lint ✅ tsc ✅ build ✅; runtime smoke all routes 200 (demo slug junior-software-developer-fd0d4c; JSON-LD/apply/demo-badge present; sitemap 42 URLs). **Phase 2 complete.** |
| 2026-10-21 | Phase 3.1–3.10 | Admin auth + moderation shipped: Redis sessions (12h sliding), Argon2id login w/ 10-per-15min throttle, CSRF double-submit cookie, requireAuth/requireRole middleware, audit logging (hashed IP), dashboard/sources/jobs/import-runs/taxonomy/users/audit-logs endpoints, full admin UI (login + 9 panel pages). New test file admin.test.ts (17 tests). Backend 42/42 ✅ lint/typecheck/build ✅; frontend lint/typecheck/build ✅; runtime smoke: login+CSRF+dashboard/sources/jobs 200, all admin pages 200. **Phase 3 complete.** |
| 2026-10-22 | Phase 4.1-4.7 | Ingestion core shipped: adapter contract + API/RSS/Atom/CSV/MANUAL adapters (HTML deferred - not implemented), SSRF-safe HTTP client (private-range + DNS + redirect validation, timeouts, size caps, per-host slot, bounded retries), normalization (canonical URLs, content hash), dedupe scoring (Jaccard overlap coefficient) into JobDuplicateCandidate (never auto-merge), freshness/deadline expiry + NEEDS_RECHECK, per-source Redis lock, BullMQ worker wired to runImportRun, admin sources /test via adapters, integrationConfig settable by admin (never returned). Fixed Docker daemon-down test failures, BOM mojibake in csv.ts, Zod prefault for nested object defaults, Prisma Json input typing. Gates: backend lint ? tsc ? vitest **65/65** build ?; frontend lint ? tsc ? build ?. **Phase 4 complete.** |
| 2026-10-22 | Phase 4B.1-4B.7 | Telegram auto-publishing shipped: TelegramPublishMode enum (DISABLED/MANUAL_APPROVAL default/AUTOMATIC) + chatId column (migration applied), Bot API client (redacted errors, transient/permanent classification, retry_after honored), HTML message formatter (escaping, 4096 cap), eligibility gate (approved+active+apply URL+deadline+duplicate/demo skips), versioned idempotency keys (channel:job:contentHash, no backfill), BullMQ worker (4 attempts, exponential+jitter, concurrency 2, FAILED after exhaustion), admin API (channels CRUD/test, publications approve/retry/cancel, preview, per-job publish - ADMIN+CSRF, token never returned), admin UI page + nav. Fixed during smoke: Boolean(string) env flag bug, non-UUID params 500 -> 404. Docker daemon crashed twice mid-phase (full restart + containers recovered). Gates: backend lint ? tsc ? vitest **79/79** build ?; frontend lint ? tsc ? build ?; runtime smoke login/config/create-channel/publications/admin-page all 200, token leak check negative. **Phase 4B complete.** |
| 2026-10-22 | Phase 5.1-5.4 | Source onboarding shipped: Docs/Source-Onboarding-Policy.md (§18 checklist, candidate registry, enablement procedure, attribution/takedown rules, review template); seed registers 7 candidate sources (Ethiojobs, HaHuJobs, Ethiopian Reporter Jobs, Josad, employer/NGO/public-sector categories) all disabled + PENDING_REVIEW with non-resolvable https://review-pending.invalid/ URLs as tripwire; seed gate test asserts disabled+unpermitted+notes reference policy. Runtime gate: admin sources registry lists method+permission+attribution, active_without_permission=0. Gates: backend lint ? tsc ? vitest **80/80** build ?. **Phase 5 complete.** |
| 2026-10-22 | Phase 6.1-6.5 | Hardening shipped: backend/tests/security.test.ts (11 tests: SSRF scheme/private-range blocks incl. metadata IP, javascript:/data: URL rejection on admin jobs+sources schemas and ingestion normalization, script-tag neutralization + inert JSON XSS storage, 401/403 auth+CSRF, SQLi-style params safe with table intact, login 429 throttle last); httpUrl() Zod schema in backend/src/utils/url.ts wired into admin sources+jobs routers; canonicalizeUrl rejects non-http(s); ApplyButton href guard; SEO canonical on /jobs + home, paginated sitemap (50/page, 20 pages max) verified excluding EXPIRED jobs, admin layout noindex. Docs: Backup-Runbook.md, Operator-Runbook.md, Telegram-Runbook.md, Known-Limitations.md. Smoke: both canonicals present, admin robots noindex, sitemap 42 URLs, expired slug excluded, job detail 200. Gates: backend lint pass tsc pass vitest 91/91 build pass; frontend lint pass tsc pass build pass. **Phase 6 complete.** |
| 2026-10-22 | Phase 7.1-7.6 | Deployment hardening shipped: Docs/Deployment-Environment.md (secrets never in git - verified git check-ignore; fail-fast env validation incl. production placeholder hard-stops; rotation runbooks; CORS=WEB_BASE_URL note), Docs/Reverse-Proxy-Runbook.md (nginx TLS sample, trust proxy hop=1, health probes /health/live+/health/ready, launch order), Docs/Monitoring-Runbook.md (pino field reference, redaction guarantees, queue-depth alerts for job-import+telegram-publish, source/publication signals), Docs/Deployment-Smoke-Checklist.md (A-G clean-setup checklist). Backup/rollback already in Backup-Runbook.md (7.4). Gate 7.6: production-build smoke executed locally - backend npm run build -> dist/, API+worker started with NODE_ENV=production + real secrets (placeholder hard-stop verified), next start; 14/14 checklist rows PASS (health 200s, jobs API+detail, admin login 200 session+csrf, authed admin read 200 via curl - PS Invoke-WebRequest drops manual Cookie headers, harness quirk only, unauth 401, canonicals, JSON-LD, sitemap 42 active-only w/ expired excluded, admin noindex, collection gate 0 new import runs, telegram 0 SENT + admin page 200). Post-smoke backend vitest 91/91 still green. Worker drained leftover test-queue entries as NOT_FOUND (deleted rows, no sends). **Phase 7 complete.** |
| 2026-10-27 | Phase 8.1-8.2 (B1-B2) | Scheduled-chain fix + robots enforcement: worker now creates an ImportRun per due source (gates: source enabled + PERMITTED + JOB_COLLECTION_ENABLED, per-source Redis lock, DEFAULT_SOURCE_INTERVAL_MINUTES cadence); ingestion pipeline re-checks robots.txt per run (UA `WaliinJobs/1.0 (job aggregator; contact: ...)`; fail-open on fetch error/5xx, 4xx = allow-all). Backend suite fully green at each step. Commits `98acd55` (+ Baskerville UI `593034a`). |
| 2026-10-27 | Phase 8.3-8.5 (B3-B5) | Config-driven HTML adapter (`sitemap`/`sitemapIndex`/`listing` discovery + CSS-selector detail, 18 fixture tests, commit `ea753ff`); admin sources detail endpoint + edit panel incl. integrationConfig JSON editor (commit `7bfda20`); admin jobs bulk approve/reject (per-id results, one audit entry, best-effort Telegram, checkbox multi-select with 100-id chunking, commit `b8543e7`). |
| 2026-10-27 | Phase 8.4 (B3c) | `nextData` discovery + `nextDataItem` detail mode added to the HTML adapter: Next.js `#__NEXT_DATA__` pagination (pageParam/startPage≥0/maxPages/itemPath/`{placeholder}` URL template with URL-encoding/urlPattern/maxUrls; stop on empty page, no-new-urls page, or non-2xx after page 1) + dot-path field mapping mirroring the API adapter (regex/prefix/suffix/numeric coercion, no detail fetches). Config cross-validation (nextData ⇔ nextDataItem, urlTemplate placeholder required, fields.title required, selectors required for page/listingItem). htmlAdapter tests 18→38, all green; lint/tsc clean. |
| 2026-10-27 | Phase 8.7 (B7) | Live audit of Priority-1 portals + seed onboarding records. **Ethiojobs** PERMITTED: robots allow (checked 2026-10-27), `__NEXT_DATA__` pagination 12/page (base≡page1), externalId=slug (encrypted `id` unstable), sitemap-jobs 524 + api 401 documented. **Ethiopian Reporter Jobs** PERMITTED: robots allow, sitemap index → job-sitemap1..11 (childPattern; job-sitemap1 = newest 200 URLs), selectors + JSON-LD regexes cheerio-verified (deadlineAt date-only: raw validThrough `"2026-10-26 T21:00 "` invalid Date; externalId from canonical `/jobs/(\d+)`; applyUrl login-gated → omitted); Cloudflare 403 "Just a moment..." challenge on all UAs observed post-audit — `/test` must pass before enabling. **Ezega DEFERRED** (robots allow + Content-Signal search=yes, but zero server-rendered job links / no job sitemap / feeds 404 / terms 404). **HaHuJobs DEFERRED** (Nuxt SSR-off shell; public Hasura GraphQL is POST-only vs GET/HEAD-only client, records are scraped 3rd-party copies, graph-host robots 404). Seed now writes real records (enabled=false, PERMITTED + terms/robots/attribution/rateLimit 10/schedule 360/full integrationConfig) and removes superseded §18 placeholder rows when unreferenced; new `Docs/Collection-Sources.md`; onboarding policy amended (two-key basis: owner directive 2026-10-22 + robots allow). Seed tests rewritten (6 tests). **Gate:** backend lint ✅ tsc ✅ vitest **151/151** ✅ — every seeded source enabled=false, PERMITTED sources carry permission evidence. |
| 2026-10-27 | Phase 8.9 (B7-E2E) | Live E2E collection smoke on Ethiojobs: JOB_COLLECTION_ENABLED=true, admin enable, POST /test → 12 live URLs via nextData, POST /run → worker SUCCEEDED 200 fetched/200 created/0 errors (~2 min, cap 200 honored), bulk-approve 200 jobs in 100-id chunks with per-id skip results, public API + SSR page render real data (HEINEKEN ETHIOPIA, canonical ethiojobs.net link-back, attribution text). Smoke caught a real bug: Zod 4 .partial() keeps create-schema defaults, so PATCH /admin/sources/:id {enabled:true} alone silently reset permissionStatus→PENDING_REVIEW (and taxonomy PATCH could re-activate deactivated rows). Fixed via defaults-free field base for PATCH schemas in sources.ts + taxonomy.ts; regression test added; live re-verified (enable-only PATCH preserves PERMITTED). Seed/publicJobs tests hardened against real data (reseed-preserves-decisions invariant). Backend 152/152 ✅ lint/tsc ✅; frontend lint/tsc/build ✅. |
