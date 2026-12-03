# Deployment Smoke-Test Checklist

Phase 7.5/7.6. Clean-setup checklist ending with a **production-build smoke test**. Execute top-to-bottom; every step must show the stated result. Historical execution records below are not substitutes for a current run.

## Current verification status

**Execution date:** 2026-11-03  
**Environment:** Windows desktop (`KerchansheGroup`), Waliin-Jobs workspace  
**Scope:** Backend deployment-readiness review; no deployment or production data changes were made.

- Backend lint: **PASS**.
- Backend TypeScript typecheck: **PASS**.
- Backend production build (`prisma generate` + `tsc -p tsconfig.build.json`): **PASS**.
- Infrastructure-independent backend tests: **PASS — 66/66 tests across 5 files**.
- Full backend integration/API suite: **BLOCKED**. Docker API access was denied; PostgreSQL `127.0.0.1:5433` and Redis `127.0.0.1:6379` were unavailable, and local socket binding was restricted. The full run recorded 84 passed, 52 skipped, and 37 infrastructure-dependent failures.
- Current production API, worker, database, Redis, HTTPS, and 14-row smoke checks: **NOT VERIFIED in this environment**.

Run the complete checklist on a host with the selected production data services available before sign-off.

## A. Prerequisites

- [ ] Node ≥22, npm, Docker (or managed Postgres 17 + Redis 7) available
- [ ] Repo cloned; no secrets committed: `git check-ignore backend/.env frontend/.env.local` both match
- [ ] Copy `.env.example` → `backend/.env`, set real `SESSION_SECRET` (32+ chars) and non-placeholder `ADMIN_BOOTSTRAP_PASSWORD`
- [ ] `frontend/.env.local`: `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000` (or public API origin)

## B. Install

```powershell
# root
docker compose up -d
docker inspect --format "{{.State.Health.Status}}" waliin-jobs-postgres   # healthy
docker inspect --format "{{.State.Health.Status}}" waliin-jobs-redis      # healthy

# backend
cd backend; npm ci; npx prisma generate

# frontend
cd ..\frontend; npm ci
```

- [ ] Both installs clean; Prisma client generated at `backend/src/generated/prisma`

## C. Migrate + seed/bootstrap

```powershell
cd backend
npx prisma migrate deploy      # applies all migrations to empty DB
npm run seed                   # categories/regions/cities + demo jobs + admin (Argon2id)
```

- [ ] `migrate deploy` reports all migrations applied, zero failed
- [ ] Seed idempotent (safe to re-run); admin row exists exactly once

## D. Test (quality gates)

```powershell
cd backend; npm run lint; npx tsc --noEmit --pretty false; npm test; npm run build
cd ..\frontend; npm run lint; npx tsc --noEmit --pretty false; npm run build
```

- [ ] Backend: lint clean, tsc clean, **all tests pass**, build emits `dist/`
- [ ] Frontend: lint clean, tsc clean, build emits `.next/`

## E. Start (production mode)

```powershell
# API (fails fast on placeholder secrets — expected failure mode if .env not set)
cd backend
$env:NODE_ENV='production'
node dist\src\server.js                 # listening on :4000

# Worker (separate terminal/session, same env)
node dist\src\worker.js

# Web
cd ..\frontend
npm run start                           # :3000
```

- [ ] API log line: `Waliin-Jobs API listening` with `nodeEnv: production`
- [ ] Worker starts, registers `job-import` + `telegram-publish` schedules without error

## F. Smoke (all must be 200 / correct)

| # | Check | Command / action | Expected |
|---|---|---|---|
| 1 | Liveness | `GET :4000/health/live` | 200 |
| 2 | Readiness | `GET :4000/health/ready` | 200 (DB+Redis ok) |
| 3 | Jobs API | `GET :4000/api/v1/jobs?limit=5` | 200, `data[]`, meta pagination |
| 4 | Job detail API | `GET :4000/api/v1/jobs/<slug>` (demo seed slug) | 200, description + applyUrl |
| 5 | Admin login | `POST :4000/api/v1/admin/auth/login` (bootstrap creds) | 200 + `wj_session`/`wj_csrf` cookies |
| 6 | Admin authed read | `GET :4000/api/v1/admin/jobs` + `x-csrf-token` | 200 |
| 7 | Admin 401 | `GET :4000/api/v1/admin/jobs` no cookie | 401 |
| 8 | Web home | `GET :3000/` | 200, canonical link present |
| 9 | Web jobs list | `GET :3000/jobs` | 200, canonical `/jobs` |
| 10 | Web job detail | `GET :3000/jobs/<slug>` | 200, JobPosting JSON-LD |
| 11 | Sitemap | `GET :3000/sitemap.xml` | 200, only ACTIVE+APPROVED |
| 12 | Admin page | `GET :3000/admin/login` | 200, `robots: noindex, nofollow` |
| 13 | Collection gate | env `JOB_COLLECTION_ENABLED=false` | no import runs start |
| 14 | Telegram gate | `TELEGRAM_PUBLISHING_ENABLED=false` | no publishes, admin Telegram page loads |

- [ ] All 14 rows pass

## G. Sign-off

- [ ] Re-run `npm test` after smoke (DB still healthy): backend all green
- [ ] Stop all processes by PID; `docker compose down` only when finished (keep volumes)
- [ ] Record date, commit SHA, and any deviations below

### Execution log

| Date | Commit | Result | Notes |
|---|---|---|---|
| 2026-10-22 | `58aa0fa` + Phase 7 docs | **HISTORICAL: 14/14 PASS** | Historical local production-build smoke on Windows/Docker. This result is retained for traceability and is not the current verification status above. Backend `npm run build` → `dist/`; API+worker run with `NODE_ENV=production` + non-placeholder `SESSION_SECRET`/`ADMIN_BOOTSTRAP_PASSWORD` (dotenv yields to process env); placeholder-secret hard-stop verified earlier. Web: existing `next build` + `next start`. Health `/health/live` + `/health/ready` 200; jobs API + demo detail OK; admin login 200 (session+csrf cookies) and authed admin read 200 via curl (PowerShell `Invoke-WebRequest` drops manual Cookie headers — harness quirk, not an app bug); unauth admin 401; home/jobs canonicals present; job detail JSON-LD; sitemap 42 URLs, EXPIRED demo slug excluded; admin noindex; `JOB_COLLECTION_ENABLED=false` → 0 import runs since worker start; Telegram disabled → 0 SENT publications, admin page 200. Worker drained leftover test-queue entries as `NOT_FOUND` (deleted rows) — no messages sent. |
