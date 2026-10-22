# Known Limitations

Documented at Phase 6 (hardening) per IMPLEMENTATION_PLAN 6.5. Anything not listed here is expected to work as described in the proposal (`Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx`).

## Architecture / process

- **No root workspace**: repo root has independent `backend/` and `frontend/` folders (decision D1) — install, lint, test, and build must be run per folder. No single top-level `npm test`.
- **Dev-only run shape**: API (:4000), worker, and web (:3000) are started as separate dev processes. Production process supervision (systemd/Dockerfiles for app containers) is Phase 7.
- **Docker Desktop dependency**: Postgres 17 + Redis 7 run via compose on host ports 5433/6379 (5432 was already taken by an unrelated project). No bare-metal Postgres/Redis support.
- **Redis is rebuildable, not authoritative**: sessions, schedule locks, and BullMQ queues live in Redis. Losing Redis logs out admins and drops queued retries; job/source data is unaffected (see `Backup-Runbook.md`).

## Ingestion

- **HTML adapter not implemented**: `sourceType=HTML` throws `not implemented`; only `API`, `RSS`, `CSV`, `MANUAL` can run. Real sites (Ethiojobs, HaHu, etc.) are seeded as `PENDING_REVIEW` candidates with non-resolvable `.invalid` URLs until permission review and a matching adapter/parser exist.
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
- **No end-to-end browser test suite**: coverage is API-level (Vitest/Supertest) + build/lint/tsc + manual smoke. Accessibility checks are basic (semantic markup, labels, contrast tokens) — no axe/CI a11y gate.

## Admin / security

- **Single-tenant, session-only auth**: no OAuth/SSO/MFA, no password reset flow (bootstrap password via env; rotation via DB per `Operator-Runbook.md`). Roles are `ADMIN`/`EDITOR`.
- **Rate limiting is in-process**: per-IP limiters (login 10/15 min, general 300/min) are per API process — multi-instance deployments need a shared store (e.g. Redis-backed limiter).
- **CSRF relies on SameSite cookie + header**: correct for same-site frontend/API deployment; cross-site embeds are not supported.
- **`integrationConfig` is write-only but not encrypted at rest**: secrets in source config live in Postgres plaintext columns (never returned by API, never logged). Encrypting with KMS/envelope encryption is post-Phase-6 work.

## Telegram

- **Off by default, manual approval by default**: `TELEGRAM_PUBLISHING_ENABLED=false`, channels `MANUAL_APPROVAL`, disabled until onboarding checklist (`Telegram-Runbook.md`) completes.
- **No backfill / no history import**: only newly approved jobs publish (plus explicit per-job publish). Old approved jobs are not posted.
- **No media posts**: text-only HTML messages (≤4096 chars); no photos, buttons beyond plain links, or inline keyboards.
- **One worker, serial sends**: no horizontal fan-out; fine for expected volume, not for high-frequency posting.

## Operations

- **No down-migrations**: rollback = restore from backup (`Backup-Runbook.md`).
- **No CI/CD yet**: quality gates (`lint`, `tsc`, `test`, `build`) run manually per folder; no hosted pipeline (Phase 7).
- **No structured metrics/tracing**: pino JSON logs only — no Prometheus/OTel dashboards.
- **Known environment quirks**: Prisma 7 Rust-free client is generated into `backend/src/generated/prisma` (gitignored — regenerate after clone); dev admin is `admin@example.com` / `replace_me_before_setup` and must be rotated before any real deployment.
