# Collection Sources — Live Audit Record

Source of truth: `Docs/Source-Onboarding-Policy.md` (permission model) and
`Docs/Proposal/Waliin-Jobs_Implementation_Proposal_v1.00.docx` §18 (initial candidate list).

This document records the **live audit performed 2026-10-27** for the Priority-1 Ethiopian job
portals named in the proposal. Every permission decision here rests on two inputs:

1. **Owner directive 2026-10-22** — the platform owner authorized collection from the Priority-1
   portals listed as PERMITTED below, subject to attribution and canonical link-back.
2. **robots.txt allow** — each source's `robots.txt` was fetched and read on the audit date
   (UA `WaliinJobs/1.0 (job aggregator; contact: admin@localhost)`); none of the PERMITTED sources
   disallow the paths we fetch.

All sources are seeded `enabled=false`. Enabling is always an explicit admin action
(`PATCH /api/v1/admin/sources/:id` or direct DB), never a reseed.

## 1. Audit summary table

| Source | Base URL | Robots (checked 2026-10-27) | Terms / Privacy | Permission | Discovery | Status |
|---|---|---|---|---|---|---|
| Ethiojobs | `https://ethiojobs.net/jobs` | Allow `/` (disallows `/auth/*`, `/api/*`, `/users/*`) — OK | https://ethiojobs.net/terms-of-service | `PERMITTED` — owner directive + robots allow | Next.js `__NEXT_DATA__` pagination (`?page=N`) | Ready (seeded disabled) |
| Ethiopian Reporter Jobs | `https://www.ethiopianreporterjobs.com/` | Allow `/` (disallows `wp-admin`, `wc-logs`, `jobsearch_pmedia` uploads) — OK | https://www.ethiopianreporterjobs.com/terms-and-conditions/ + https://www.ethiopianreporterjobs.com/privacy-policy/ | `PERMITTED` — owner directive + robots allow | Sitemap index → `job-sitemap1..11` | Ready but **CAUTION**: Cloudflare 403 challenge observed — see §3 |
| Ezega | `https://www.ezega.com/Jobs/` | Allow `/` (Content-Signal `search=yes,ai-train=no,use=reference`; training crawlers disallowed — we are not a training crawler) | None found (terms/privacy pages 404) | Not decided — review incomplete | **None working** | **DEFERRED** — see §4 |
| HaHuJobs | `https://www.hahu.jobs/` | www robots.txt 200, Allow all; graph host `graph.aggregator.hahu.jobs` robots.txt 404 | https://www.hahu.jobs/privacy-policy | Not decided — provenance review required | Nuxt SSR-off shell; public Hasura GraphQL (POST-only) | **DEFERRED** — see §5 |

Out of scope (recorded for completeness):

- **Josad**, employer career pages, NGO recruitment pages, public-sector vacancy pages — remain
  `PENDING_REVIEW` placeholder rows per proposal §18; no audit performed.
- **api.ethiojobs.net** — official-ish JSON API responds `401 Unauthorized` (requires partner
  credentials). Not pursued; the authenticated API is out of scope for this phase.

## 2. Ethiojobs — PERMITTED, ready

- **Permission basis**: owner directive 2026-10-22 + `https://ethiojobs.net/robots.txt` allow
  (checked 2026-10-27). Aggregation permitted with attribution and canonical link-back; both are
  configured on the source record (`attributionText`, public job page links to canonical URL).
- **Discovery**: server-side Next.js. `/jobs?page=N` returns a `#__NEXT_DATA__` JSON blob with
  `props.pageProps.jobs.data` (12 jobs/page; ~1092 jobs, last page 91). Base URL ≡ `?page=0` ≡
  `?page=1` (verified live). Adapter mode `nextData` + detail mode `nextDataItem`: job URLs are
  rendered from the `{slug}` template and all detail fields come from the listing payload — **no
  detail-page fetches**, so a full 200-job backfill ≈ 17 requests.
- **Fields**: `title`, employer `company.name`, description HTML `description`, region `state`,
  postedAt `date_published`, deadlineAt `date_expiry`, applyUrl `career_page_link` (frequently
  empty → null).
- **externalId = `slug`** — the `id` field is an encrypted blob that is unstable across fetches;
  the slug is the stable, canonical identifier and is also the canonical URL path.
- **Not usable**: `https://ethiojobs.net/sitemap-jobs.xml` returns HTTP 524 (origin timeout);
  `api.ethiojobs.net` returns 401. Pagination discovery is the reliable path.
- **Config**: rate limit 10 req/min, schedule 360 min, backfill cap 200 jobs/run,
  `urlPattern`/`maxUrls` guards on.

## 3. Ethiopian Reporter Jobs — PERMITTED, ready with caution

- **Permission basis**: owner directive 2026-10-22 + `https://www.ethiopianreporterjobs.com/robots.txt`
  allow (checked 2026-10-27; robots disallows only `wp-admin`, `wc-logs`, and `jobsearch_pmedia`
  uploads — none of our fetch paths).
- **Discovery**: `sitemap_index.xml` lists 51 child sitemaps; `childPattern: "job-sitemap"` selects
  only the 11 `job-sitemap1..11.xml` children (post/page sitemaps are excluded). `job-sitemap1`
  holds the **newest** jobs (200 URLs, lastmod 2026-10-21..22). Cap 200 URLs per run.
- **Detail selectors** (cheerio-verified live against `/jobs/133836/`):
  - title: `.careerfy-jobdetail-content-section h1`
  - employer: `.careerfy-jobdetail-content-section strong a` (regex strips the leading `@`)
  - employmentType: `.careerfy-jobdetail-content-section span`
  - description: `.jobsearch-description` (HTML, ~2.1 KB on the sample)
  - postedAt / deadlineAt / region: JSON-LD `<script type="application/ld+json">` regexes
    (`datePosted`, `validThrough`, `addressRegion`)
  - externalId: `link[rel=canonical]` → `/jobs/(\d+)`
- **`validThrough` caveat**: the raw JSON-LD value is `"2026-10-26 T21:00 "` (invalid as a JS
  `Date`); the selector regex captures the **date only**.
- **applyUrl**: "Login to Apply Job" — the apply URL is login-gated and not collectable; omitted.
- **⚠️ Cloudflare caution (2026-10-27)**: after rapid manual audit probing, the site began
  returning `403 Just a moment...` challenge pages to **all** user agents (bot, browser, Googlebot)
  on sitemaps and detail pages; `robots.txt` still returns 200. This is an IP/reputation-level
  bot challenge, not a robots or terms restriction, and it does not change the permission status.
  **Before enabling this source**, re-run `POST /api/v1/admin/sources/:id/test`; only enable when
  `/test` passes (returns discovered job URLs) from the production egress IP.

## 4. Ezega — DEFERRED (no working discovery method)

Deferred at review 2026-10-27. This is **not** a permission denial — the blocker is technical:

- `robots.txt` allows `/`; Content-Signal header `search=yes,ai-train=no,use=reference` (we do not
  train models on collected content; search indexing with attribution is the permitted use).
  Job browse paths (`/Jobs/…`) are not disallowed.
- Category and region browse pages return HTTP 200 with **zero rendered job links** — the listing
  is an ASP.NET postback and is not server-rendered.
- The XML sitemap contains no job URLs; RSS/Atom feed paths 404; Googlebot-UA and browser-UA probes
  render no listings either.
- Terms/privacy pages all 404 (only `/AboutUs` and `/ContactUs` resolve). Canonical jobs URL is
  `https://www.ezega.com/Jobs/` (`/Jobs` → 301 → `/Jobs/`).

**Re-evaluation trigger**: a server-rendered job listing, an official feed/API, or a partnership
contact. Until then, no collection config is stored on the source.

## 5. HaHuJobs — DEFERRED (structural mismatch + provenance review)

Deferred at review 2026-10-27. Not a permission denial:

- Public site (`www.hahu.jobs`) is a **Nuxt SSR-off shell** — no server-rendered listing markup to
  parse. `robots.txt` on `www` returns 200 (Allow all); privacy policy 200.
- A public **Hasura GraphQL** endpoint (`https://graph.aggregator.hahu.jobs/v1/graphql`) responds to
  POST with full introspection and a structured `jobs` table (95 fields). Not usable as-is:
  - our safe HTTP client is **GET/HEAD only by design** (SSRF/verb-abuse hardening), and adding a
    POST GraphQL adapter is a deliberate design decision requiring its own review;
  - the records are **scraped third-party copies** (`scraped_at`, `source=ethiojobs`,
    `source=ethiopian_reporter_jobs`) with many null `posted_on`/`url`/`location` values —
    publishing them would require a provenance/rights review independent of HaHu's own terms;
  - the graph host serves **no robots.txt** (404) — there is no crawl policy to honor there.

**Re-evaluation trigger**: an official first-party feed/API from HaHu, or an explicit decision to
build a POST GraphQL adapter plus a completed provenance review.

## 6. Enforcement recap

Collection is gated in the pipeline (`backend/src/ingestion/pipeline.ts`); a run only proceeds when
**all** of the following hold: `JOB_COLLECTION_ENABLED=true` (env, default false), source
`enabled=true`, `permissionStatus=PERMITTED`, and robots.txt allows the request path (robots is
re-checked per run; fetch failures fail-open and 4xx means allow-all, per `Docs/Robotstxt-Policy.md`
if present, else the onboarding policy). Every run is audited; moderation is manual
(`manual_approval`), Telegram publishing is disabled by default.
