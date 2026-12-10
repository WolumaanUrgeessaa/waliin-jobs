# Known Limitations

Documented at Phase 6 (hardening) per IMPLEMENTATION_PLAN 6.5. Anything not listed here is expected to work as described in the proposal (`Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx`).

## Architecture / process

- **No root workspace**: repo root has independent `backend/` and `frontend/` folders (decision D1) — install, lint, test, and build must be run per folder. No single top-level `npm test`.
- **Separate-process run shape**: API (:4000), worker, and web (:3000) are separate processes. Local development uses the root Compose file for PostgreSQL 17 and Redis 7; the repository does not provide production app containers or process-supervision configuration. A manual single-host production plan is documented in `Docs/Deployment-Environment.md`.
- **Local Docker Compose scope**: PostgreSQL 17 + Redis 7 run via Compose on host ports 5433/6379 (5432 was already taken by an unrelated project). This Compose file is for local development and is not a production deployment definition. Production may use managed PostgreSQL/Redis or separately hardened services.
- **Redis is rebuildable, not authoritative**: sessions, schedule locks, and BullMQ queues live in Redis. Losing Redis logs out admins and drops queued retries; job/source data is unaffected (see `Backup-Runbook.md`).

## Ingestion

- **HTML adapter is configuration-driven, not universal scraping**: `sourceType=HTML` supports sitemap URL discovery, sitemap-index discovery with child filtering, CSS-selector listing-page discovery with pagination, and Next.js `#__NEXT_DATA__` pagination with dot-path item extraction and URL templates. Detail extraction supports CSS selectors from full pages, selectors from listing items without a detail fetch, and mapped fields from `nextDataItem` records. Each mode is capped by configured URL/page limits and still requires a source-specific configuration, permitted access, robots/terms review, and successful admin connection testing. It does not execute JavaScript, bypass anti-bot challenges, infer selectors, or support arbitrary client-rendered sites without exposed HTML/`__NEXT_DATA__`.
- **Duplicate detection is heuristic**: overlap-coefficient title similarity + normalized-URL/deadline scoring, threshold 0.85 → creates an **OPEN** candidate, never auto-merges. Missed dupes and false positives are expected; humans resolve them.
- **Import freshness is conservative**: updates only when content hash or relevant fields change; `EXPIRED`/`REMOVED` transitions depend on deadlines and source runs — a source that stops running leaves its jobs untouched.
- **Freshness/lede extraction is best-effort** (heuristics on description text), not semantic summarization.
- **No media/attachments**: logos, PDF postings, and company images are not ingested (external `logoUrl` only, rendered as-is).

## Search

- **PostgreSQL FTS with `simple` config**: no Amharic/Oromo stemming or trigram fuzzy matching; Amharic queries work only as exact token matches. Spelling tolerance and synonyms are not implemented.
- **Search index is the table**: no Elasticsearch/OpenSearch; queries are filtered FTS + B-tree/EXPLAIN-planned — fine at expected scale, not benchmarked for millions of rows.

## Frontend / SEO

- **No image pipeline/optimize**: `next/image` optimization limits apply; remote images are only used from `logoUrl` with configured patterns.
- **Sitemap capped**: pagination stops at 20 pages × 50 jobs (1,000 newest ACTIVE jobs) plus all categories/locations; older jobs are reachable only by direct link/search.
- **No ISR/CDN cache strategy**: pages are request-time (`cacheComponents` disabled) — every request hits the API/DB. Fine for the target scale; a caching layer is a Phase 7+ concern.
- **No end-to-end browser or component test suite**: coverage is API-level (Vitest/Supertest) + build/lint/tsc + manual smoke. Accessibility checks are basic (semantic markup, labels, contrast tokens) — no axe/CI a11y gate.
- **CV export uses browser Print/Save-as-PDF**: templates provide print-oriented HTML and CSS page margins/break behavior, but the backend does not create binary PDFs or guarantee identical pagination across browser/printer engines.

## Admin / security

- **Single-tenant, session-only auth**: no OAuth/SSO/MFA, no password reset flow (bootstrap password via env; rotation via DB per `Operator-Runbook.md`). Roles are `ADMIN`/`EDITOR`.
- **Rate limiting is in-process**: per-IP limiters (login 10/15 min, general 300/min) are per API process — multi-instance deployments need a shared store (e.g. Redis-backed limiter).
- **CSRF relies on SameSite cookie + header**: correct for same-site frontend/API deployment; cross-site embeds are not supported.
- **`integrationConfig` is write-only but not encrypted at rest**: secrets in source config live in Postgres plaintext columns (never returned by API, never logged). Encrypting with KMS/envelope encryption is post-Phase-6 work.

## Career workspace / AI

- **Provider billing cannot be verified by the application**: operators must independently confirm the selected Gemini/Groq model and account remain within a free tier before setting the explicit free-confirmation flags. AI stays disabled by default; no paid-model auto-switch is performed.
- **AI request limits are process-level application limits**: a per-candidate daily cap (`AI_DAILY_REQUEST_LIMIT`, default 20) and per-IP 10/minute burst limiter are enforced, but distributed deployments should use a shared quota/limiter store to make limits atomic across API instances.
- **No automated candidate browser workflow yet**: registration-to-profile-to-CV/letter flows are covered by backend integration tests, but not a browser-driven E2E suite or frontend component suite.

## Telegram

- **Off by default, manual approval by default**: `TELEGRAM_PUBLISHING_ENABLED=false`, channels `MANUAL_APPROVAL`, disabled until onboarding checklist (`Telegram-Runbook.md`) completes.
- **No backfill / no history import**: only newly approved jobs publish (plus explicit per-job publish). Old approved jobs are not posted.
- **No media posts**: text-only HTML messages (≤4096 chars); no photos, buttons beyond plain links, or inline keyboards.
- **One worker, serial sends**: no horizontal fan-out; fine for expected volume, not for high-frequency posting.

## Operations

- **No down-migrations**: rollback = restore from backup (`Backup-Runbook.md`).
- **No CI/CD yet**: quality gates (`lint`, `tsc`, `test`, `build`) run manually per folder; no hosted pipeline, app Dockerfiles, or checked-in process-supervision units exist. Future containerized/orchestrated deployment remains separate from the current manual single-host plan.
- **No structured metrics/tracing**: pino JSON logs only — no Prometheus/OTel dashboards.
- **Known environment quirks**: Prisma 7 Rust-free client is generated into `backend/src/generated/prisma` (gitignored — regenerate after clone); dev admin is `admin@example.com` / `replace_me_before_setup` and must be rotated before any real deployment.
