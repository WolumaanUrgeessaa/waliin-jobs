# Source Onboarding Policy

Source of truth: `Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx` §18 (Initial Source Onboarding Policy).

This policy governs how a job source (portal, API, feed, employer page, or manual entry) moves from
*candidate* to *active collection* in Waliin-Jobs. The default for every source is:

- `enabled = false`
- `permissionStatus = PENDING_REVIEW`

No source may be active without a recorded review. The platform ships with all real candidate
sources disabled.

**Permission basis (amendment 2026-10-27)**: for the Priority-1 Ethiopian portals audited on
2026-10-27, the recorded permission basis is the **owner directive of 2026-10-22 combined with a
`robots.txt` allow** for the paths collected. This is a two-key basis: the owner authorizes
aggregation *and* the publisher's crawl policy permits the fetch. Both keys must hold continuously;
if either changes (owner revokes, robots starts disallowing the path), the source is disabled
immediately. Attribution (`attributionText`) and canonical link-back are mandatory conditions of
the directive. Full audit evidence lives in `Docs/Collection-Sources.md`.

## 1. Candidate registry

Candidate sources named in the proposal. Candidates only — this project does **not** assert that
they offer a free API or authorize scraping. Status reflects the 2026-10-27 live audit
(`Docs/Collection-Sources.md`):

| Source | Status | Method (audited) | Notes |
|---|---|---|---|
| Ethiojobs | `PERMITTED`, **disabled** | HTML — Next.js `__NEXT_DATA__` pagination | Owner directive 2026-10-22 + robots allow (checked 2026-10-27). Attribution + canonical link-back required. See `Docs/Collection-Sources.md` §2. |
| Ethiopian Reporter Jobs | `PERMITTED`, **disabled** | HTML — sitemap index → `job-sitemap1..11` + SSR/JSON-LD selectors | Owner directive 2026-10-22 + robots allow (checked 2026-10-27). ⚠️ Cloudflare 403 challenge observed; re-run `/test` before enabling. See `Docs/Collection-Sources.md` §3. |
| Ezega | `PENDING_REVIEW` — **DEFERRED** | None (no server-rendered listing, no feed) | Not a permission denial; robots allow `/` but no discovery method exists. See `Docs/Collection-Sources.md` §4. |
| HaHuJobs | `PENDING_REVIEW` — **DEFERRED** | None (Nuxt SSR-off; GraphQL is POST-only, 3rd-party scraped data) | Not a permission denial; requires POST-adapter decision + provenance review. See `Docs/Collection-Sources.md` §5. |
| Josad | `PENDING_REVIEW`, disabled | TBD during review (official API / RSS first) | Record canonical base URL, terms URL, robots.txt URL during review. |
| Employer career pages (individual) | `PENDING_REVIEW`, disabled | One registry entry per employer after review | Register each employer page separately with its own permission record. |
| NGO / development recruitment pages | `PENDING_REVIEW`, disabled | One registry entry per organization after review | Register each organization page separately with its own permission record. |
| Official public-sector vacancy pages | `PENDING_REVIEW`, disabled | One registry entry per ministry/agency after review | Public availability does not imply republication rights; review required. |

Seeded placeholder entries for unaudited candidates use `https://review-pending.invalid/...` base
URLs (RFC 2606 `.invalid` TLD — guaranteed non-resolvable) so an accidental enable can never produce
network traffic. The real canonical base URL must be recorded as part of the review, before
`POST /admin/sources/:id/test` can succeed. Sources that complete review (Ethiojobs, Ethiopian
Reporter Jobs) carry their real base URL, terms/robots URLs, attribution, and collection config —
but remain `enabled = false`; enablement is always an explicit admin action, never a reseed.

## 2. Onboarding checklist (per source)

Complete every item and record the outcome in the source's `notes` / `termsUrl` / `robotsTxtUrl` /
`attributionText` fields before changing `permissionStatus`:

1. **Record identity**: source name, canonical base URL, terms-of-use URL, robots.txt URL,
   owner/contact, intended data fields.
2. **Prefer authorized access first**: check for an official API, RSS/Atom feed, email feed,
   downloadable data, or partnership option before considering any other method.
3. **Record permission basis**: written permission, or the specific terms clause supporting the
   planned collection and reuse method. If it cannot be recorded, the source stays disabled.
4. **Set conservative limits**: rate limit and schedule (minutes) chosen conservatively; identify
   the crawler/user-agent where appropriate.
5. **Minimize and attribute**: collect only the minimum job fields; preserve attribution text;
   link every listing back to the original posting; honor removal/correction requests promptly.
6. **Unclear rights = stay disabled**: if access permission or reuse rights are unclear, keep the
   source disabled and request authorization instead of scraping.

## 3. Enablement procedure

A source may only become `enabled = true` after `permissionStatus = PERMITTED` is recorded, and
every enabled source must:

1. Pass `POST /admin/sources/:id/test` (connection test through the SSRF-safe HTTP client),
2. Produce a documented import run (`ImportRun` record with counters) via `POST /admin/sources/:id/run`
   (requires `JOB_COLLECTION_ENABLED=true`),
3. Show method (`sourceType`), permission status, and attribution in the sources registry
   (`GET /api/v1/admin/sources`).

Enforcement defaults in code:

- Job collection is disabled globally (`JOB_COLLECTION_ENABLED=false`); runs cannot even be queued
  until an owner turns it on.
- Sources are created disabled with `PENDING_REVIEW` permission.
- The SSRF-safe client blocks private/loopback/metadata addresses, enforces timeouts, response-size
  caps, and per-host request spacing regardless of source settings.
- `PATCH /admin/sources/:id` with `permissionStatus: DENIED` or `enabled: false` takes effect
  immediately; runs for denied sources fail closed.

## 4. Attribution and takedowns

- `attributionText` is preserved per source and shown wherever source attribution is rendered;
  the public `GET /api/v1/sources/public` endpoint exposes only id, name, and last-success
  timestamps — never credentials, integration config, or permission notes.
- Removal or correction requests: set `status: REMOVED` on affected jobs (or disable the source),
  then respond to the requester; audit log records who changed what (`AuditLog`, hashed IPs only).

## 5. Review record template

Append to `notes` when reviewing:

```
Reviewed: <date> by <user>
Method: API | RSS | CSV | MANUAL | HTML
Basis: <written permission ref | terms clause URL | partnership note>
Terms URL: <url>
robots.txt: <url> (checked: allow/Disallow for intended path)
Rate limit: <n>/min, schedule: <m> min
Attribution: <text shown with listings>
Decision: PERMITTED | DENIED | PENDING_REVIEW
```
