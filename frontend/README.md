# Waliin-Jobs Frontend

Next.js (App Router) public site for Waliin Jobs. Talks to the backend **only** over the documented HTTP API (`NEXT_PUBLIC_API_BASE_URL`) — never PostgreSQL/Redis directly.

## Stack

- Next.js 16 + React 19 + TypeScript
- Tailwind CSS 4 (brand theme: deep blue + orange from `Docs/Resource Master/Brand Master`)
- Server components + `force-dynamic` data pages (no build-time API dependency)

## Commands

```powershell
npm install
# create .env.local from values below
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm run build
npm start
```

`.env.local`:

```
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

## Pages

| Route | Notes |
|---|---|
| `/` | Hero search, latest jobs, categories, location shortcuts, freshness note |
| `/jobs` | Search + filters (region, category, employment type, experience, date posted, sort), pagination; filters persisted in the URL |
| `/jobs/[slug]` | Full detail, source attribution, deadline, apply button to original source, JobPosting JSON-LD (accurate fields only) |
| `/categories`, `/categories/[slug]` | Taxonomy browsing |
| `/locations`, `/locations/[slug]` | Region/city browsing |
| `/about`, `/privacy`, `/terms` | Static content |
| `/contact` | Validated form with honeypot abuse protection → `POST /api/v1/contact` |
| `/sitemap.xml`, `/robots.txt` | SEO; sitemap includes approved active jobs + taxonomy |

## Conventions

- Timestamps are stored in UTC and rendered with `Intl` in a consistent format.
- Demo listings are visibly badged; nothing implies verification that has not happened.
- Apply links open the original publisher in a new tab with a clear “you will leave Waliin Jobs” notice.
- No flag emojis; accessible semantics (labels, focus styles, skip link, keyboard navigation).
