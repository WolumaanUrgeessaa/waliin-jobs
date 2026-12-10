# Render + Vercel Deployment

This setup is a temporary free preview. Render runs the API, PostgreSQL, and Redis-compatible Key Value service; Vercel runs the Next.js frontend. The background worker is omitted because Render does not offer a free continuously running worker.

## Render

1. In Render, create a Blueprint from `WolumaanUrgeessaa/waliin-jobs` on `main`. Render reads the root `render.yaml` and previews the API, database, and Key Value resources before applying them.
2. Confirm the Blueprint preview shows free plans. This preview is not suitable for production: the free Postgres database expires after 30 days, free Key Value data can disappear on restart, and the API may spin down while idle. No background worker runs, so queued email/in-app notifications, scheduled collection, and other worker jobs will not be processed. Do not store important user data here.
3. When prompted for the environment group values, supply:
   - `ADMIN_BOOTSTRAP_EMAIL`: the initial administrator email.
   - `ADMIN_BOOTSTRAP_PASSWORD`: a unique strong password. Save it securely; the initial deploy hook creates only this administrator and does not add demo job data.
   - `API_BASE_URL`: the public HTTPS URL of `waliin-jobs-api` after Render creates it.
   - `WEB_BASE_URL`: the production Vercel URL after the frontend project is created. Set this before using browser-based sign-in or admin pages.
4. The API startup command applies Prisma migrations. After the first successful API deploy, the one-time hook creates the initial administrator.
5. Verify `https://<api-host>/health/live` returns HTTP 200.

## Vercel

1. Import `WolumaanUrgeessaa/waliin-jobs` as a new Vercel project.
2. Set **Root Directory** to `frontend` and keep the Next.js framework preset and detected build settings.
3. Set these variables for Production (and Preview if previews should use a separate API):
   - `NEXT_PUBLIC_API_BASE_URL`: the public Render API origin, such as `https://waliin-jobs-api.onrender.com` (no `/api/v1` suffix).
   - `NEXT_PUBLIC_SITE_URL`: the production Vercel URL.
4. Deploy and note the production URL. Add it to Render's `WEB_BASE_URL` and redeploy the API so CORS allows the frontend origin. Keep `API_BASE_URL` set to the API's public URL for OAuth callback construction.
5. Verify the frontend loads, the public jobs/categories/locations API requests succeed, and administrator sign-in works.

## Optional integrations

Email, AI, Telegram publishing, and social OAuth remain disabled unless their corresponding provider settings and secrets are configured. Do not add backend secrets as `NEXT_PUBLIC_*` Vercel variables. Job collection remains disabled until each source has been reviewed and explicitly enabled.

## Ongoing releases

Render and Vercel can both watch `main` and deploy on pushes. In this temporary preview, the API applies migrations at startup. Free Postgres has no backups, so do not treat this environment as durable. To make it production-ready, upgrade Postgres and Key Value to persistent paid plans and deploy the worker on a paid continuous plan.
