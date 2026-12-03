# Monitoring & Logging Runbook

Phase 7.3. Observability baseline: structured JSON logs (pino), health probes, admin operational views, and Redis/BullMQ queue introspection. No external APM is required at target scale.

## Structured logs

API and worker emit pino JSON to stdout (one object per line):

| Field | Meaning |
|---|---|
| `level` | 10 trace … 50 fatal (`LOG_LEVEL` filters; production = `info`) |
| `time` | epoch ms |
| `req.id` / `requestId` | correlation id — grep all lines of one request |
| `req` / `res` | `{method, url, statusCode}`, `responseTime` |
| `msg` | event description; errors include `runId`, `publicationId` where applicable |

**Redaction guarantees**: pino redacts `req.headers.cookie` / `authorization`; import errors pass through `safeErrorMessage` (scrubs URLs/credentials); Telegram errors pass through `redactTelegramText`. Tokens/secrets must never appear — if one does, treat as a P1 bug and rotate the secret.

### Aggregation

- Ship stdout to your collector (systemd journal, Docker `json-file` driver, Loki, ELK, CloudWatch).
- Useful queries:
  - Error rate: `level>=40` grouped by `res.statusCode`, `req.url`
  - Slow requests: `responseTime>1000`
  - Import failures: `msg` contains import run failure + `runId`
- Keep ≥30 days retention for audit support (audit trail itself lives in DB: Admin → Audit).

## Health probes

| Probe | Endpoint | Alert when |
|---|---|---|
| API liveness | `GET :4000/health/live` | non-200 for 2 min → restart |
| API readiness | `GET :4000/health/ready` | non-200 for 1 min → page (DB/Redis down) |
| Web liveness | `GET :3000/` | non-200 for 2 min → restart |

`/health/ready` checks Postgres + Redis round-trips; it is the earliest signal of infra failure.

## Queue / worker health

Worker has no HTTP endpoint — inspect Redis (authoritative for BullMQ state):

```powershell
# depths (queue names: job-import, telegram-publish)
docker exec -i waliin-jobs-redis redis-cli ZCARD bull:job-import:wait
docker exec -i waliin-jobs-redis redis-cli ZCARD bull:job-import:active
docker exec -i waliin-jobs-redis redis-cli ZCARD bull:job-import:failed
docker exec -i waliin-jobs-redis redis-cli ZCARD bull:telegram-publish:wait
docker exec -i waliin-jobs-redis redis-cli ZCARD bull:telegram-publish:failed
```

**Alerts:**
- `wait` > 50 sustained 15 min → worker down or source flood.
- `failed` growing → inspect job errors (poison-job purge in `Operator-Runbook.md`).
- Worker process absent (supervisor) → everything stalls; restart worker.

**Application-side signals** (admin UI or SQL):
- Sources: `failureCount` increasing / `lastImportRunAt` stale beyond 2× `intervalMinutes`.
- Import runs: Admin → Import Runs — status breakdown; consecutive `FAILED` runs.
- Telegram: publications stuck in `PENDING_APPROVAL` (needs human) vs `FAILED` (needs retry).
- Duplicates: count of `OPEN` `JobDuplicateCandidate` growing unbounded.

## Log hygiene

- `LOG_LEVEL=debug` only while diagnosing — debug logs full request/response detail.
- Rotate container logs (Docker `max-size`/`max-file`) — pino writes stdout only, no files to rotate in-app.
- Time sync matters for cross-host correlation (all timestamps epoch ms, UTC).
