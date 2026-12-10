# Production Environment & Secrets

Phase 7.1. Backend validates configuration **fail-fast at process start** (`backend/src/config/env.ts`): any missing/invalid value throws before the server binds, and production refuses placeholder secrets.

## Rules

1. **Secrets never live in source control.** Only `.env.example` (root, placeholders) is committed. Real values go in `backend/.env` (git-ignored, verified via `git check-ignore`) or the orchestrator's secret store. Frontend runtime config goes in `frontend/.env.local` (git-ignored).
2. **Fail-fast validation** runs on import of `config/env.ts` — invalid config = crash loop with a precise message (`Invalid environment configuration: <field>: <reason>`). No partial startups.
3. **Production hard stops** (thrown when `NODE_ENV=production`):
   - `SESSION_SECRET` invalid: too short (<32) **or** still the placeholder value (the shipped placeholder is 31 chars, so it fails the length check first)
   - `ADMIN_BOOTSTRAP_PASSWORD` still `replace_me_before_setup`
4. `TELEGRAM_PUBLISHING_ENABLED=true` without `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHANNEL_ID` also refuses to start.
5. **Generate real secrets**: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` for `SESSION_SECRET` (≥32 chars enforced).

## Production variable set

| Variable | Production value | Why |
|---|---|---|
| `NODE_ENV` | `production` | secure cookies, prod hard stops, minified Next output |
| `API_PORT` / `WEB_PORT` | 4000 / 3000 (or proxied) | behind reverse proxy per `Reverse-Proxy-Runbook.md` |
| `WEB_BASE_URL` | `https://<public-host>` | **CORS allow-origin** for browser admin calls — wrong value = all admin API calls blocked |
| `API_BASE_URL` | `https://api.<public-host>` or same host path | absolute URL building |
| `DATABASE_URL` | managed Postgres DSN (TLS via `?sslmode=require`) | dev compose default is localhost-only |
| `REDIS_URL` | managed Redis URL (TLS/rediss if offered) | sessions + queues |
| `SESSION_SECRET` | 48+ random bytes | cookie signing; rotation logs everyone out |
| `ADMIN_BOOTSTRAP_EMAIL` / `_PASSWORD` | strong unique values | only used when the admin row does not exist; **delete env values after first seed** |
| `LOG_LEVEL` | `info` | `debug` only while diagnosing (contains request logs) |
| `JOB_COLLECTION_ENABLED` | `false` → `true` only after source review | collection gate |
| `TELEGRAM_*` | unset / `TELEGRAM_PUBLISHING_ENABLED=false` until runbook done | see `Telegram-Runbook.md` |
| `NEXT_PUBLIC_API_BASE_URL` | `https://<public-api-host>` | baked at **build time** — rebuild frontend when it changes |

### Docker Compose frontend API URL

Set `NEXT_PUBLIC_API_BASE_URL` before building the web image. It must be an origin reachable from visitors' browsers, such as `https://api.example.com` or the public site origin when the reverse proxy routes `/api` to the API service. Do not use `localhost` or the Compose service name `api` for a public deployment: browser requests would target the visitor's own computer or an unresolvable internal hostname.

The Compose build now fails if this value is missing, rather than silently embedding the local-development default. For example, put the public origin in the repository-root `.env` (not `backend/.env`) and rebuild the web image:

```dotenv
NEXT_PUBLIC_API_BASE_URL=https://api.example.com
NEXT_PUBLIC_SITE_URL=https://www.example.com
```

```sh
docker compose -f docker-compose.yml -f docker-compose.app.yml build web
docker compose -f docker-compose.yml -f docker-compose.app.yml up -d
```

After deployment, verify `https://api.example.com/health/ready` returns 200 and that `https://api.example.com/api/v1/jobs`, `/api/v1/categories`, and `/api/v1/locations` are reachable. Changing the variable requires rebuilding the web image; changing only the running container environment is not sufficient.

## Recommended single-host production plan

This is a deployment recommendation, not an implemented deployment automation package. Do not expose the application or change production data until the target host, data-service ownership, secrets, backup destination, and HTTPS certificate process are approved.

### Preferred target: Linux server

Use a supported Ubuntu or Debian Linux server for the first single-host deployment. Linux provides standard `systemd` supervision, predictable Node.js service execution, mature nginx + Certbot tooling, and straightforward PostgreSQL/Redis client support. Windows Server remains possible, but it would require NSSM/WinSW or Task Scheduler for service supervision and a separately maintained IIS/nginx HTTPS setup; it is not the recommended default for this Node/Express/Next.js stack.

### Service topology

1. **Data services:** Prefer managed PostgreSQL 17-compatible and Redis 7-compatible services with TLS, automated backups, access controls, and private networking. If self-hosting on the same Linux machine is unavoidable, run separately hardened PostgreSQL/Redis services or a deliberately production-hardened Compose stack; do not reuse the development credentials or publicly exposed ports from the root `docker-compose.yml`.
2. **Application processes:** Build the backend and frontend on the release host or in a controlled build environment. Run three separately supervised processes: API (`node dist/src/server.js`), worker (`node dist/src/worker.js`), and web (`next start`). `systemd` is preferred over adding PM2 as an application dependency; PM2 is a reasonable operator-managed alternative when its startup, log, and restart configuration is documented and backed up.
3. **Reverse proxy and HTTPS:** Put nginx or an equivalent reverse proxy in front of the API and web processes. Terminate TLS there, keep Node ports private on loopback/firewall rules, set the exact `WEB_BASE_URL`, and use the proxy configuration in `Reverse-Proxy-Runbook.md`. Use Certbot or the hosting provider's certificate manager with an explicit renewal check.
4. **Secrets:** Store backend secrets in the host secret store or a root-readable environment file outside the repository. Store frontend public API configuration in `frontend/.env.local` before the production build. Remove bootstrap credentials after the initial admin is created, and never place database, Redis, OAuth, AI, or Telegram secrets in frontend variables.
5. **Release and database workflow:** Take a verified PostgreSQL dump before release migrations, stop or drain the worker as appropriate, run `npx prisma migrate deploy`, start API/worker/web under supervision, and verify `/health/live` then `/health/ready` before admitting traffic. Do not use `prisma migrate reset` in production.
6. **Worker and recovery:** Supervise the worker independently so API health does not hide a stopped ingestion/Telegram process. Alert on worker absence, failed queue growth, stale source runs, and readiness failures. Follow `Monitoring-Runbook.md`, `Operator-Runbook.md`, and `Backup-Runbook.md` for restart, restore, and rollback procedures.

### Future containerized/orchestrated deployment

Container images for the API, worker, and web, CI/CD, managed secret injection, rolling migrations, and orchestrator health checks are future work. They are not present in this repository and must not be implied by the local Compose file or the manual single-host plan.

## Secret lifecycle

- **Rotate `SESSION_SECRET`**: update + restart API → all admin sessions invalid → users re-login. Do quarterly or on suspected leak.
- **Rotate admin password**: update the `User` row (Argon2id re-hash via app or `npm run seed`-style script); bootstrap env values are inert once the row exists — remove them.
- **Rotate Telegram token**: BotFather `/revoke`, update env, restart, re-Test channels (`Telegram-Runbook.md` §8).
- **Database creds**: rotate via managed-Postgres tooling; update `DATABASE_URL`; rolling restart.
- **Audit**: login failures/role changes are audit-logged with salted-hashed IPs; no secret is ever logged (pino redaction + `safeErrorMessage`/`redactTelegramText`).

## Local parity check

```powershell
# must FAIL fast with placeholder secrets:
$env:NODE_ENV='production'; $env:SESSION_SECRET='replace_with_long_random_secret'
node dist/src/server.js   # exits 1: "SESSION_SECRET must be at least 32 characters"
```
