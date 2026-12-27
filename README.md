# WarkaStocks_Group12

Multi-tenant inventory, sales, purchasing, and restock management platform built with Express/Prisma/PostgreSQL (`backend/`) and Next.js (`frontend/`).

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
- **Health Check Path:** `/api/v1/health/ready`
- **Required env vars:** `NODE_ENV`, `PORT`, `DATABASE_URL`, `JWT_SECRET`, `COOKIE_SECRET`, `PROXY_SECRET` (must match Vercel), `FRONTEND_ORIGIN`, `TRUST_PROXY` (start with `2` for Vercel -> Render)
- **Optional env vars:** `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`, `AUTH_RATE_LIMIT_MAX`, `PG_POOL_MAX`, `PG_IDLE_TIMEOUT_MS`, `PG_CONNECTION_TIMEOUT_MS`, `PG_STATEMENT_TIMEOUT_MS`, `RESTOCK_NIGHTLY_ENABLED`, `RESTOCK_NIGHTLY_HOUR`
- **Nightly restock forecast:** the API runs it in-process at `RESTOCK_NIGHTLY_HOUR` (Addis Ababa time, default 2) and catches up after downtime. If the service sleeps when idle, also schedule `node dist/scripts/restock-nightly.js` as a Render Cron Job; repeating a night is safe.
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
- Because this repository is public, configure encrypted backups to a **private** destination (never GitHub Actions artifacts here) using `BACKUP_DATABASE_URL`, `BACKUP_PASSPHRASE`, and write-only storage credentials, and test restoring into a fresh scratch database before going live.
