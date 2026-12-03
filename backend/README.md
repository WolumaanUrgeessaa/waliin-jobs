# Waliin-Jobs Backend

Express + TypeScript REST API (`/api/v1`), Prisma/PostgreSQL data layer, BullMQ background worker (ingestion + Telegram publishing + application notification outbox). Source of truth for the product: `../Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx`.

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
npm run worker         # background worker (ingestion/telegram queues + application notification outbox)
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

## Candidate application notifications

- Application submissions, administrator status changes, interview scheduling/updates, and candidate reminders write durable outbox rows in the same transaction as the related change.
- The worker polls the PostgreSQL outbox and delivers due events to the candidate's in-app notification inbox (`GET /api/v1/notifications`). Keep the worker process running in production; reminder events are held until their `dueAt` time.
- Optional email uses the Resend HTTPS API and runs independently from in-app delivery. Set `EMAIL_ENABLED=true`, `RESEND_API_KEY`, and a verified `EMAIL_FROM` in the backend runtime environment. Keep the API key server-side; email events created while the feature is disabled stay skipped and are not backfilled.
- Email delivery has its own retry state and exponential backoff. The worker uses a stable provider idempotency key and stops uncertain retries before Resend's 24-hour key window expires. Reminder emails are canceled when the reminder is completed/canceled before delivery.
- Administrators can review terminal delivery failures at `/admin/email-deliveries`. Retry actions are audited; retrying after the provider idempotency window may duplicate a message and requires explicit confirmation. The page masks recipient addresses.
- Apply migrations `20261107140000_application_notification_outbox`, `20261107151000_application_email_delivery`, and `20261109095000_application_email_manual_retry_generation` before starting an API/worker release that uses these models. Keep the existing worker process running in production.
- Resend API references: [Send Email](https://resend.com/docs/api-reference/emails/send-email), [Authentication](https://resend.com/docs/api-reference/introduction), and [Idempotency Keys](https://resend.com/docs/dashboard/emails/idempotency-keys).

## Health

- `GET /health/live` — process liveness.
- `GET /health/ready` — database + redis readiness (200/503, no secrets/infra detail).

## Security defaults

- Secrets via env only; production rejects placeholder secrets at boot.
- Argon2id password hashing (OWASP params).
- Helmet, CORS locked to `WEB_BASE_URL`, global API rate limit, request-id correlation.
- Job collection and Telegram publishing disabled by default; sources ship disabled until permission review (proposal §18).
