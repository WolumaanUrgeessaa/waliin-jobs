# Telegram Runbook

How to set up, test, and operate the optional Telegram auto-publishing pipeline (Phase 4B). Everything here is off by default: `TELEGRAM_PUBLISHING_ENABLED=false` and every channel starts in `MANUAL_APPROVAL` mode.

## 1. Create the bot (BotFather)

1. In Telegram, open **@BotFather** → `/newbot` → choose a name and username (must end in `bot`).
2. Copy the **bot token** (`123456789:AA...`).
3. Store it as `TELEGRAM_BOT_TOKEN=...` in `backend/.env`. The API only ever exposes a masked value (`...ABC`); the full token is never returned by any endpoint.
4. Restart API + worker after changing the env var.

## 2. Create the channel and grant the bot admin rights

1. Create the public channel (e.g. `@WaliinJobs`).
2. Channel → **Administrators** → **Add Admin** → search your bot → grant at minimum:
   - **Post messages** (required)
   - **Edit messages** (required — publications are edited on retry/status change)
   - *Optional:* Delete messages (useful for takedown of a bad post)
3. Get the **channel ID**:
   - For public channels the `@username` works directly as `chatId`.
   - For numeric IDs: forward a channel post to **@userinfobot** / **@getidsbot**, or post once and read `message.chat.id` from the Bot API `getUpdates`.
4. Get the bot token test working: `https://api.telegram.org/bot<TOKEN>/getMe`.

## 3. Register the channel in the admin UI

Admin → **Telegram** → **Channels** → Add channel:

| Field | Meaning |
|---|---|
| `chatId` | `@channelusername` or numeric id |
| `label` | Display name |
| `publishMode` | `MANUAL_APPROVAL` (default) or `AUTO` |

The channel row is created **enabled**, but nothing can be sent until `TELEGRAM_PUBLISHING_ENABLED=true` — use **Test** first (calls `getMe` + `getChat`) before relying on it.

`TELEGRAM_PUBLISHING_ENABLED=true` **and** channel `enabled=true` are both required before anything is sent.

## 4. Publish modes

- **MANUAL_APPROVAL** (default, required by policy for initial enablement): approving an admin job creates `TelegramPublication` rows in `PENDING_APPROVAL`. An admin must **Approve** each publication (or use **Publish** on the job page) → queued → sent.
- **AUTO**: approved + active jobs are enqueued immediately by the approve hook. Eligibility still applies (below).
- **No backfill**: publications are only created for jobs approved *after* the channel exists/`noBackfill` semantics — existing approved jobs are not mass-posted. To post a specific old job, use the per-job **Publish** action (Admin → Jobs → detail → Telegram publish).

### Eligibility (`checkJobEligibility`)

A job is publishable only if: `reviewStatus=APPROVED`, `status=ACTIVE`, not a demo job, has a valid `applyUrl` (http/https), deadline not passed (if set), and no **OPEN** duplicate candidate with score ≥ 0.85.

### Idempotency

Each publication gets `idempotencyKey = channelKey:jobId:contentHash[0..16]`. Republishing the same unchanged job to the same channel is a no-op; editing the job changes the hash and allows a new post. There is no DB-level `(channelId, jobId)` unique — retries reuse the same publication row.

## 5. Testing safely

1. Use a private test channel first; add it with `MANUAL_APPROVAL`, test, then enable.
2. Admin → Telegram → **Preview** renders the exact HTML (escaped, ≤4096 chars) without sending.
3. Approve one known job → **Approve** publication → confirm it appears in the channel.
4. Flip to `AUTO` only after a successful manual round-trip.

## 6. Rate limits & failure handling

- Bot API practical limits: ~30 messages/second overall, ~20/minute per group. The worker publishes serially per queue with jittered backoff (`attempts: 4`).
- Transient errors (429, 5xx, network) → retried with backoff; `retry_after` from Telegram is honored when present.
- Permanent errors (403 bot kicked, 400 bad chat id) → after final attempt the publication becomes `FAILED` with a redacted reason.
- If the bot loses admin rights: publications fail with 403 — re-grant admin, then **Retry** the failed publications.
- Queue backed up: check worker is running; purge poison jobs per `Operator-Runbook.md`.

## 7. Recovery

| Situation | Action |
|---|---|
| Bot token rotated | Update `TELEGRAM_BOT_TOKEN`, restart API+worker, re-run **Test** on each channel |
| Channel deleted/recreated (new id) | Update `chatId`; old publications to the dead chat stay `FAILED` |
| Duplicate posts suspected | Check `idempotencyKey` uniqueness: jobs are never auto-posted twice unchanged; delete stray messages manually |
| Publishing disabled mid-flight | Set `TELEGRAM_PUBLISHING_ENABLED=false` → queued jobs stay queued (eligibility/config checked at send time), no partial sends |

## 8. Secret rotation

1. BotFather → `/revoke` → new token.
2. Update `.env`, restart, **Test** channels.
3. Old token is invalid immediately; no API state stores the raw token (only a masked suffix for display).

## 9. Troubleshooting

| Symptom (Test button) | Cause | Fix |
|---|---|---|
| `getMe failed: Not Found` (HTTP 502) | `TELEGRAM_BOT_TOKEN` in `backend/.env` is still the shipped placeholder `replace_with_bot_token` — Telegram returns 404 for unknown tokens. The panel's "Bot token configured" also reports **no** for placeholders. | Create a real bot with @BotFather (§1), set `TELEGRAM_BOT_TOKEN`, restart API + worker (§1.4), re-run **Test**. The API now fails fast with an actionable placeholder message instead of Telegram's 404. |
| `Telegram bot token is not configured` | `TELEGRAM_BOT_TOKEN` empty/unset | Set it in `backend/.env` (§1) and restart. |
| `getMe failed: Unauthorized` | Token revoked or mistyped | Re-issue via BotFather `/revoke` (§8), update env, restart. |
| `getChat failed: Not Found` | Wrong `@username`/chat id, or bot was never added to the channel | Verify the channel field (e.g. `@walin_jobs`), add the bot as administrator (§2). |
| `getChat failed: Forbidden ... bot is not a member` | Bot removed from the channel | Re-add the bot as admin (§2). |
| Test passes but nothing posts | `TELEGRAM_PUBLISHING_ENABLED=false`, channel `publishMode` still `MANUAL_APPROVAL`, or job ineligible | Enable publishing (§3/§4), approve the publication in Admin → Telegram, check eligibility rules (§4). |
