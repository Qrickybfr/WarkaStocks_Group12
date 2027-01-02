# WarkaStocks_Group12

Multi-tenant inventory, sales, purchasing, and restock management platform built with Express/Prisma/PostgreSQL (`backend/`) and Next.js (`frontend/`).

One sign-in serves every role; the role page before it makes sure an account is used only for a role it has. A person with several roles uses one email and switches between them after signing in.

- [User guide](docs/user-guide.md) for owners, storekeepers and sales representatives
- [Administrator guide](docs/admin-guide.md) for running, backing up and restoring the system
- [Runbook](docs/runbook.md) for deploying, releasing, rolling back and monitoring
- [Licences of the libraries used](docs/licences.md)
- [API description](backend/docs/openapi.yaml)

## Try it with Docker

```bash
docker compose up --build
docker compose exec backend npm run create-super-admin
```

Then open http://localhost:3000. For development, use the setup below instead.

## Local Setup

1. **Start PostgreSQL 16 (port `5433`)**
   ```bash
   cd backend
   docker compose up -d
   ```
   Create the test database once if running backend tests:
   ```bash
   docker compose exec postgres createdb -U warka warka_test
   ```

2. **Create local env files (never commit `.env` files)**
   - Copy `backend/.env.example` to `backend/.env` and set local values for `JWT_SECRET` (>= 32 chars) and `COOKIE_SECRET` (`FRONTEND_ORIGIN` defaults to `http://localhost:3000`). Leave `PROXY_SECRET` unset locally and keep `TRUST_PROXY=0`.
   - Copy `frontend/.env.local.example` to `frontend/.env.local` (`NEXT_PUBLIC_API_URL=/api/v1`, `BACKEND_URL=http://localhost:4000`, `SESSION_COOKIE_NAME=ws_session`).

3. **Install backend deps, generate Prisma Client, migrate, and seed**
   ```bash
   cd backend
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npm run db:seed      # local-only fixed dev accounts
   npm run seed:demo    # optional demo business with 56 days of sales history; prints random passwords once
   ```
   > Note: `backend/prisma.config.ts` requires `DATABASE_URL` to be set before `npx prisma generate`. `prisma/seed.ts` refuses any non-local host and `NODE_ENV=production`. `seed-demo.ts` refuses non-local hosts and `NODE_ENV=production` unless `CONFIRM_DEMO_SEED=YES` is explicitly set.

4. **Build and start the backend (`http://localhost:4000`)**
   ```bash
   cd backend
   npm run build
   node dist/server.js  # or: npm run dev
   ```

5. **Install, build, and start the frontend (`http://localhost:3000`)**
   ```bash
   cd frontend
   npm ci
   npm run build
   npm run start -- -p 3000  # or: npm run dev
   ```

## Deployment (Neon + Render + Vercel)

GitHub Actions deploys: every commit on `main` that passes CI goes to staging, and a tag such as `v1.0.0` goes to production after two approvals. [docs/runbook.md](docs/runbook.md) explains the one-time setup, releases, rollback and what to do when something breaks. The settings of each service are below.

```text
Browser -> Vercel (Next.js frontend + proxy.ts + /api rewrite)
               -> injects server-only x-warka-proxy-secret header
               -> Render (Express API + TRUST_PROXY + proxySecret middleware)
               -> Neon (PostgreSQL with sslmode=require)
```

> List only environment variable **names** in docs and code. Generate fresh random values in each platform dashboard and never commit secrets.

### 1. Neon (PostgreSQL 16)
- Create a PostgreSQL 16 database close to your Render region and keep `sslmode=require` on both URLs:
  - **Pooled URL** (`-pooler` hostname) -> Render `DATABASE_URL`
  - **Direct URL** (non-pooler hostname) -> migrations and encrypted backups (`BACKUP_DATABASE_URL`)

### 2. Render (Backend API)
- **Root Directory:** `backend` | **Runtime:** Node 22
- **Build Command:** `npm ci && npx prisma generate && npm run build`
- **Start Command:** `npx prisma migrate deploy && node dist/server.js`
- [render.yaml](render.yaml) holds these settings for staging and production: in Render choose New > Blueprint.
- **Health Check Path:** `/api/v1/health/ready`
- **Required env vars:** `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECRET`, `PROXY_SECRET` (must match Vercel), `FRONTEND_ORIGIN`, `TRUST_PROXY` (start with `2` for Vercel -> Render)
- **Optional env vars:** `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX`, `PG_POOL_MAX`, `PG_IDLE_TIMEOUT_MS`, `PG_CONNECTION_TIMEOUT_MS`, `PG_STATEMENT_TIMEOUT_MS`, `RESTOCK_NIGHTLY_ENABLED`, `RESTOCK_NIGHTLY_HOUR`, `GEMINI_API_KEY` (photo import; without it only typing rows works), `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` (used when the first model is busy), `CLOSED_BUSINESS_RETENTION_DAYS`, `APP_ENV`, `SENTRY_DSN`
- **Nightly restock forecast:** the API runs it in-process at `RESTOCK_NIGHTLY_HOUR` (Addis Ababa time, default 2) and catches up after downtime. At the same hour it compares stock with its movements and deletes the data of accounts closed long enough ago. If the service sleeps when idle, also schedule `node dist/scripts/nightly.js`; repeating a night is safe.
- Bootstrap the first Super Admin from the Render shell (prompts interactively with hidden input):
  ```bash
  cd backend
  npm run create-super-admin
  ```
- Do **not** run `prisma/seed.ts` in production.

### 3. Vercel (Frontend)
- **Root Directory:** `frontend` | **Framework:** Next.js | **Node.js:** 22.x
- **Required env vars:** `NEXT_PUBLIC_API_URL` (`/api/v1`), `BACKEND_URL` (server-only Render URL), `SESSION_COOKIE_NAME` (`ws_session`), `PROXY_SECRET` (server-only, must match Render — never prefix with `NEXT_PUBLIC_`)
- Redeploy after changing `NEXT_PUBLIC_API_URL` or `BACKEND_URL` (both are read at build time).

### 4. Post-Deploy Checks & Backups
- Verify `/api/v1/health/live` and `/api/v1/health/ready` return `200`.
- Confirm direct Render requests without or with the wrong `x-warka-proxy-secret` return `403`, while requests through Vercel succeed.
- Verify `req.ip` and `TRUST_PROXY` in Render logs (both through Vercel and with a spoofed `X-Forwarded-For` directly against Render).
- Verify browser sign-in/reload/sign-out across roles and confirm `PROXY_SECRET` / `BACKEND_URL` never leak to client bundles or responses.
- Turn on the daily encrypted backup as described in [docs/admin-guide.md](docs/admin-guide.md#backups). This repository is public, so backups go to private storage and never to GitHub Actions artifacts.

## Checks

| What | Command |
| --- | --- |
| Backend tests (needs `warka_test`) | `cd backend && npm test` |
| Frontend tests | `cd frontend && npm test` |
| End-to-end tests (both apps running, seeded database) | `cd frontend && npx playwright test` |
| API description | `cd backend && npx @stoplight/spectral-cli lint docs/openapi.yaml` |
| Photo import accuracy (real Gemini calls, needs photos) | `cd backend && npm run eval:ai` |
| All nightly jobs, now | `cd backend && npm run nightly` |
| Load test for 50 users | `node scripts/load-test.mjs` |
| API types after editing `openapi.yaml` | `cd frontend && npm run gen:api` |
