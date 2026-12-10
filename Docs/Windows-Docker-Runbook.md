# Windows 11 + Docker Desktop Runbook

This runbook starts the Waliin-Jobs application locally on Windows 11 with Docker Desktop. It is a local verification stack, not a public production deployment.

## Scope

The base `docker-compose.yml` provides PostgreSQL 17 and Redis 7. The opt-in `docker-compose.app.yml` adds three application services:

- `api` — Express API on `http://localhost:4000`.
- `worker` — BullMQ ingestion and Telegram publishing worker.
- `web` — Next.js application on `http://localhost:3000`.

The application stack uses Docker service names for internal database and Redis connections. Browser-facing API configuration is baked into the web image through `NEXT_PUBLIC_API_BASE_URL`.

## Prerequisites

1. Start Docker Desktop and wait until the engine reports running.
2. Confirm `backend/.env` exists and contains real local values copied from `.env.example`.
3. Keep `JOB_COLLECTION_ENABLED=false` and `TELEGRAM_PUBLISHING_ENABLED=false` unless the source and Telegram onboarding procedures have been completed.
4. Do not commit `backend/.env` or any other secret file.

## Start

From the repository root:

```powershell
$env:NEXT_PUBLIC_API_BASE_URL = 'http://localhost:4000'
$env:NEXT_PUBLIC_SITE_URL = 'http://localhost:3000'
docker compose -f docker-compose.yml -f docker-compose.app.yml up --build -d
```

The first build installs dependencies and creates the Prisma client inside the backend image. Apply migrations separately:

```powershell
docker compose -f docker-compose.yml -f docker-compose.app.yml run --rm api npx prisma migrate deploy
```

Run the seed only for an intentional local database bootstrap:

```powershell
docker compose -f docker-compose.yml -f docker-compose.app.yml run --rm api npm run seed
```

## Verify

```powershell
docker compose -f docker-compose.yml -f docker-compose.app.yml ps
Invoke-RestMethod http://localhost:4000/health/live
Invoke-RestMethod http://localhost:4000/health/ready
Invoke-WebRequest http://localhost:3000/ -UseBasicParsing
```

Inspect logs without exposing environment values:

```powershell
docker compose -f docker-compose.yml -f docker-compose.app.yml logs --tail=100 api worker web
```

## Stop and clean up

Stop containers while retaining database volumes:

```powershell
docker compose -f docker-compose.yml -f docker-compose.app.yml down
```

Do not use `down -v` unless intentionally deleting the local PostgreSQL and Redis data volumes. Do not run `prisma migrate reset` against a database containing data you need.

## Boundaries

This stack does not provide TLS, a reverse proxy, production secrets management, external backups, CI/CD, or internet-facing hardening. Those remain deployment concerns documented in `Deployment-Environment.md` and `Reverse-Proxy-Runbook.md`.
