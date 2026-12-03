# Operator Runbook

Day-2 operations for the Waliin-Jobs backend/worker/frontend. The service map below describes local development using the repo-root Compose stack. Production process supervision and data-service topology are deployment-specific; see `Deployment-Environment.md` for the recommended manual single-host plan.

## Service map

| Process | Start (dev) | Port | Notes |
|---|---|---|---|
| API | `npm run dev` in `backend/` | 4000 | Express 5, Zod validation, BullMQ producer |
| Worker | `npm run worker` in `backend/` | — | BullMQ consumers: `job-import`, `telegram-publish` |
| Web | `npm run dev` in `frontend/` | 3000 | Next.js |
| Postgres | `docker compose up -d` | 5433 | 5432 belongs to an unrelated project — never touch it |
| Redis | (same command) | 6379 | AOF enabled |

Health: `GET :4000/health/live` (liveness), `GET :4000/health/ready` (DB + Redis deps).

## Common incidents

### A source stopped importing

1. Admin → **Sources** → check `lastImportRunAt`, `failureCount`, `nextRunAt`, and the latest run's `status`/`errorMessage`.
2. Common causes:
   - **Permission status not PERMITTED** or `enabled=false` — expected for onboarding sources (see `Docs/Source-Onboarding-Policy.md` §18). Enable only after review.
   - **429/5xx from the site** — backoff handles it: `failureCount` grows, `nextRunAt` is pushed out exponentially. No action needed until it recovers.
   - **Rate limited repeatedly** — lengthen the source's `intervalMinutes`, or pause it (`enabled=false`).
   - **HTML adapter** (`sourceType=HTML`) — supports sitemap, sitemap-index, selector-based listing pagination, and Next.js `__NEXT_DATA__` discovery. Detail extraction can use full-page selectors, listing-item selectors, or mapped `nextDataItem` fields. It requires valid source-specific JSON configuration and a successful connection test; it does not execute JavaScript or bypass anti-bot challenges.
   - **Expired credentials** for authenticated APIs — update `integrationConfig` (admin → Source edit). Config is write-only through the API; tokens are never returned.
3. Force a one-off run: admin → Sources → **Run now** (rejects disabled/non-PERMITTED sources). Or `POST /api/v1/admin/sources/:id/run` with CSRF header.
4. If Redis is down: source lock and schedule fail — restore Redis, then re-trigger.

### Ingestion produced bad/dupe jobs

1. Admin → **Jobs** → filter `reviewStatus=PENDING`; approve/reject.
2. Suspected duplicates open a `JobDuplicateCandidate` (status `OPEN`, score ≥ 0.85) in the admin duplicates view — merge/reject there; nothing auto-merges.
3. To mass-invalidate a bad batch: reject the batch's jobs, fix the adapter/normalizer, re-run the source (imports re-create rows as PENDING).
4. Full re-index for search issues: search is live PostgreSQL FTS — no separate index step; if `tsvector` looks wrong, run `npm run migrate:fts`-equivalent (re-apply migration `2026...fts` or `UPDATE` the `search_vector` column via the migration SQL).

### Migrations

```powershell
# apply pending migrations (production-style)
npx prisma migrate deploy

# dev: create + apply + regenerate client
npx prisma migrate dev
```

- Backend requires `npm run generate` output at `backend/src/generated/prisma` (gitignored) — after fresh clone, run `npx prisma generate`.
- Always dump before migrating (see `Backup-Runbook.md`).

### Restore / rollback

Follow `Backup-Runbook.md`. Rollback = restore pre-migration dump + fix `_prisma_migrations` row. There are no down-migrations.

### Worker crashed or queue stuck

```powershell
docker exec -i waliin-jobs-redis redis-cli KEYS 'bull:*'
docker exec -i waliin-jobs-redis redis-cli -n 0 ZRANGE bull:job-import:wait 0 -1 WITHSCORES
```

- Restarting the worker re-registers schedules and retries failed jobs (attempts: 4, exponential backoff).
- To purge a poison job: `docker exec -i waliin-jobs-redis redis-cli DEL bull:job-import:<jobId>` (find id via the `wait`/`failed` zsets).
- Telegram failures after 4 attempts move to `TelegramPublication.status=FAILED` — retry from Admin → Telegram → Publications (**Retry** button).

### Secrets / credential hygiene

- All secrets come from `.env` (never committed): `SESSION_SECRET`, `ADMIN_BOOTSTRAP_*`, `TELEGRAM_BOT_TOKEN` (optional).
- Rotate a leaked session secret: change `SESSION_SECRET` and restart API — all admin sessions invalidate (users re-login).
- Rotate the bootstrap admin password by updating the admin row (Argon2id) — `ADMIN_BOOTSTRAP_PASSWORD` is only used when the admin row does not exist.
- Audit log IPs are salted-hashed; raw IPs are not stored.

## Log triage

API/worker log JSON via pino (`level`, `msg`, `requestId`, `req.url`, `res.statusCode`). Grep by `level>=40` for errors; import errors carry `runId`; Telegram errors carry `publicationId`. Never log tokens — `safeErrorMessage`/`redactTelegramText` scrub URLs-in-secrets and message text.
