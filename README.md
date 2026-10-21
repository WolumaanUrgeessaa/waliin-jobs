# Waliin-Jobs

Ethiopia job discovery & aggregation platform — collect, normalize, deduplicate, and display permitted job listings from multiple sources in one searchable, mobile-friendly website, always directing applicants to the original source.

**Source of truth:** `Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx` (v2.0, 21 Oct 2026) · **Execution tracker:** [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md)

## Repository layout

| Path | Contents |
|---|---|
| `backend/` | Express + TypeScript REST API (`/api/v1`), Prisma/PostgreSQL data layer, source adapters, BullMQ background worker (ingestion + Telegram publishing). |
| `frontend/` | Next.js App Router + React + TypeScript public site and admin UI. Talks to the backend **only** over the documented HTTP API. |
| `Docs/` | Proposal and brand/resource masters. |
| `docker-compose.yml` | PostgreSQL 17 + Redis 7 for development. |

> **Owner-approved deviation (D1):** the proposal asks for two separate Git repositories; the project owner approved a **single repository with two fully independent folders**. There is intentionally **no root `package.json` / workspace** — each folder installs, builds, and runs on its own, and the frontend never imports backend source or connects to PostgreSQL/Redis directly.

## Prerequisites

- Node.js 22+ and npm 11+
- Docker Desktop (PostgreSQL + Redis for development)
- Git

## Quick start

```powershell
# 1. Infrastructure (from repo root)
docker compose up -d

# 2. Backend
cd backend
Copy-Item ..\.env.example .env      # then edit values
npm install
npx prisma migrate deploy
npm run seed                        # demo data + admin bootstrap
npm run dev                         # API on http://localhost:4000
# npm run worker                    # background worker (separate terminal)

# 3. Frontend (separate terminal)
cd frontend
npm install
npm run dev                         # Web on http://localhost:3000
```

## Quality gates

Run in **both** `backend/` and `frontend/` before declaring any phase complete:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
```

## Security defaults

- Secrets only via environment variables; `.env` is git-ignored; `.env.example` holds placeholders.
- Job collection is **disabled by default** (`JOB_COLLECTION_ENABLED=false`); sources ship disabled until their terms/access permissions are reviewed and recorded (see `Docs/Proposal`, §18).
- Telegram publishing is **disabled by default** and starts in `manual_approval` mode; the bot token is never exposed to the frontend, logs, or API responses.
- Admin actions are authorized server-side by role (least privilege) — hiding UI is not authorization.

## Documentation

- `IMPLEMENTATION_PLAN.md` — phased task plan, acceptance criteria, progress log.
- `backend/README.md` — API contract, data model, ingestion, worker, testing.
- `frontend/README.md` — pages, SEO, design system, testing.
- `Docs/Proposal/` — full product/engineering specification.
