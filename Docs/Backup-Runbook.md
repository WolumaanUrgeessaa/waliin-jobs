# Backup & Restore Runbook

Target: Waliin-Jobs data services. The repo-root Docker Compose file is the local-development stack; production may use managed PostgreSQL/Redis or separately hardened services. This runbook's commands assume the named local containers and must be adapted for managed services.

## What must be backed up

| Data store | Criticality | Notes |
|---|---|---|
| PostgreSQL (`waliin_jobs`) | **Critical** | Jobs, sources, admin users, Telegram channels/publications, audit logs, import runs, duplicate candidates |
| Redis (`waliin-jobs-redis`) | Rebuildable | Admin sessions (12-hour sliding window), ingestion schedule locks, BullMQ queues |

Redis content is **not** authoritative backup data:
- Sessions use a 12-hour sliding window; if Redis is lost, administrators and candidates may need to sign in again.
- Queue and schedule state can be rebuilt by restarting the worker, but queued retries that were not persisted or recovered may need to be re-triggered or reviewed.
- BullMQ jobs stuck in a crashed run are re-queued on worker restart (`queue.resume()` + `job.retry()` semantics), and each source has its own Redis lock with TTL.
- Schedules (BullMQ repeatable jobs) are re-registered by `scheduleNextRun()` on worker boot.

Still, Redis runs with `--appendonly yes` and the `redisdata` volume, so an AOF snapshot survives container restarts.

## Taking a backup

### PostgreSQL logical dump (recommended, works regardless of volume state)

```powershell
# From repo root (PowerShell). Timestamp for the filename:
$ts = Get-Date -Format "yyyyMMdd_HHmmss"

docker exec waliin-jobs-postgres pg_dump -U postgres -d waliin_jobs `
  --no-owner --no-privileges --format=custom `
  --file=/tmp/waliin_jobs_$ts.dump

docker cp waliin-jobs-postgres:/tmp/waliin_jobs_$ts.dump `
  .\backups\waliin_jobs_$ts.dump
```

Create `backups\` first if it does not exist (`New-Item -ItemType Directory backups`). Copy dumps off the machine (or at minimum off the Docker volume) regularly — a dump inside the same Docker host is not a real backup.

Plain-SQL alternative (human-diffable, larger):

```powershell
docker exec waliin-jobs-postgres pg_dump -U postgres -d waliin_jobs `
  --no-owner --no-privileges --clean --if-exists > backups\waliin_jobs_$ts.sql
```

### Full physical backup (optional, faster restore)

```powershell
docker stop waliin-jobs-postgres
docker run --rm -v waliin-jobs_pgdata:/data -v ${PWD}\backups:/backup `
  alpine tar czf /backup/pgdata_$ts.tar.gz -C /data .
docker start waliin-jobs-postgres
```

Note the volume name prefix comes from the compose project: `docker volume ls` shows `waliin-jobs_pgdata`.

### Redis (optional)

```powershell
docker exec waliin-jobs-redis redis-cli BGSAVE
docker cp waliin-jobs-redis:/data/dump.rdb .\backups\redis_$ts.rdb
```

## Restoring

### From a custom-format dump

```powershell
# 1. Stop API + worker so nothing writes during restore
# 2. Drop and recreate the database
docker exec -i waliin-jobs-postgres psql -U postgres -d postgres -c `
  "DROP DATABASE IF EXISTS waliin_jobs WITH (FORCE);"
docker exec -i waliin-jobs-postgres psql -U postgres -d postgres -c `
  "CREATE DATABASE waliin_jobs OWNER postgres;"

# 3. Stream the dump in (pg_restore reads custom format from stdin)
Get-Content -Raw backups\waliin_jobs_<ts>.dump -Encoding Byte |
  docker exec -i waliin-jobs-postgres pg_restore -U postgres -d waliin_jobs --no-owner --no-privileges
```

If piping binary data through PowerShell is unreliable on your shell, prefer `docker cp` of the file into the container, then `docker exec ... pg_restore -U postgres -d waliin_jobs /tmp/file.dump`.

### Verify after restore

```powershell
Invoke-RestMethod http://localhost:4000/health/ready
'(
  SELECT count(*) FROM "Job";
)' | docker exec -i waliin-jobs-postgres psql -U postgres -d waliin_jobs
```

Then: log in as admin, check a public job page and the admin jobs list.

### Rollback of a bad migration

There is no automatic down-migration script. Procedure:

1. Identify the last known-good migration: `docker exec -i waliin-jobs-postgres psql -U postgres -d waliin_jobs -c 'SELECT * FROM "_prisma_migrations" ORDER BY finished_at DESC LIMIT 5;'`
2. Restore from the dump taken before the migration (preferred), **or** hand-write an inverse DDL and apply it via `psql`.
3. Mark the failed migration row as rolled back in `_prisma_migrations` so `prisma migrate deploy` can proceed: set `rolled_back_at` and `logs` appropriately, or delete the failed row after fixing the schema.
4. Re-run `npx prisma migrate deploy` (dev: `npx prisma migrate dev`).

## Cadence

- Nightly logical dump minimum while live; retain 14 daily + 8 weekly.
- Take an immediate dump before every `prisma migrate deploy` and before any seed re-run (`npm run seed` upserts but is not transactional across tables).
