# Waliin-Jobs Backend

Express + TypeScript REST API (`/api/v1`), Prisma/PostgreSQL data layer, BullMQ background worker (ingestion + Telegram publishing). Source of truth for the product: `../Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx`.

## Stack

- Node 22, Express 5, TypeScript (ESM/NodeNext)
- PostgreSQL 17 + Prisma 7 (Rust-free client, `@prisma/adapter-pg`)
- Redis 7 (node-redis for health/sessions; ioredis for BullMQ)
- Zod (env + request validation), pino (structured logs, redaction)
- Vitest + Supertest (integration tests against Docker services)

## Commands

```powershell
npm install
npm run dev            # API on http://localhost:4000 (tsx watch)
npm run worker         # background worker (ingestion/telegram queues)
npm run lint           # eslint
npm run typecheck      # tsc --noEmit
npm test               # vitest (requires docker compose services + backend/.env)
npm run build          # prisma generate + tsc → dist/
npm run migrate        # prisma migrate dev (dev)
npm run migrate:deploy # apply committed migrations (prod)
npm run seed           # demo data + admin bootstrap (idempotent)
```

Copy `../.env.example` → `backend/.env` first (never commit `.env`).

## Layout

```
prisma/schema.prisma     data model (proposal §7 + §9.6)
prisma/migrations/       committed migrations
prisma/seed.ts           seed entry (tsx)
src/config/env.ts        Zod-validated environment (fail-fast)
src/app.ts               express app assembly
src/server.ts            API entrypoint (graceful shutdown)
src/worker.ts            BullMQ worker entrypoint
src/lib/                 prisma, redis, queues, logger, password hashing
src/middleware/          request context, error handler, 404
src/routes/              health + api routers (public/admin routers grow per phase)
src/seed/run.ts          seed logic (idempotent)
src/generated/prisma/    generated Prisma client (git-ignored)
tests/                   vitest integration tests
```

## Health

- `GET /health/live` — process liveness.
- `GET /health/ready` — database + redis readiness (200/503, no secrets/infra detail).

## Security defaults

- Secrets via env only; production rejects placeholder secrets at boot.
- Argon2id password hashing (OWASP params).
- Helmet, CORS locked to `WEB_BASE_URL`, global API rate limit, request-id correlation.
- Job collection and Telegram publishing disabled by default; sources ship disabled until permission review (proposal §18).
