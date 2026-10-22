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
