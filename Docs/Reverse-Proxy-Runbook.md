# Reverse Proxy & TLS Runbook

Phase 7.2. The app speaks plain HTTP on `:4000` (API) and `:3000` (web). Terminate TLS at a reverse proxy; keep Node ports private (firewall / bind `127.0.0.1`).

## Orchestrator health checks

Already wired — use these probes (no auth, cheap):

| Endpoint | Meaning | Use |
|---|---|---|
| `GET :4000/health/live` | process is up | liveness / restart policy |
| `GET :4000/health/ready` | Postgres + Redis reachable (503 otherwise) | readiness / load-balancer pool |
| `GET :3000/` | Next.js serves | web liveness (TCP or 200 check) |

Worker has no HTTP port — monitor via process supervision + queue depth (`Monitoring-Runbook.md`).

Express is configured with `app.set('trust proxy', 1)` so client IPs (rate limiting, audit salt) come from `X-Forwarded-For` written by the proxy — put **exactly one** trusted proxy in front (or adjust the hop count).

## nginx (TLS via certbot)

```nginx
# /etc/nginx/sites-available/waliin-jobs
# certbot --nginx -d www.example.com -d api.example.com

# redirect http -> https
server {
    listen 80;
    listen [::]:80;
    server_name www.example.com api.example.com;
    return 301 https://$host$request_uri;
}

# API
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name api.example.com;

    ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;

    client_max_body_size 64k;          # JSON only, no uploads

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}

# Web (Next.js)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name www.example.com;

    ssl_certificate     /etc/letsencrypt/live/www.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/www.example.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

No WebSocket upgrade needed (no WS endpoints). Rate limiting is application-side; an optional nginx `limit_req_zone` (e.g. `100r/m`) can sit in front as a coarse shield — keep the limit above the app's 300/min general limiter so app-level auth throttling still triggers first.

## Required cross-origin settings

- API CORS origin is exactly `WEB_BASE_URL` (credentialed requests) — set it to the public web origin, e.g. `https://www.example.com`. One origin only.
- Cookies are `HttpOnly` + `SameSite=Lax` + `Secure` (when `NODE_ENV=production`) — requires HTTPS end-to-end for admin login to work.
- `NEXT_PUBLIC_API_BASE_URL` must be the **public** API origin and is baked at frontend **build time** — rebuild after change.

## Launch order (clean host)

1. `docker compose up -d` (or managed Postgres/Redis) → healthy.
2. `npx prisma migrate deploy` → `npm run seed` (first boot only).
3. API: `node dist/src/server.js` → probe `/health/ready` = 200.
4. Worker: `node dist/src/worker.js`.
5. Web: `next start` → probe `/` = 200.
6. Proxy certs + reload. Run `Docs/Deployment-Smoke-Checklist.md`.
