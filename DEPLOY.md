# Warka Stocks Deployment Guide

This guide covers deploying **Warka Stocks** using **Neon** (PostgreSQL), **Render** (Express backend API), and **Vercel** (Next.js frontend).

> Only **environment variable names** are listed below. Never commit real secrets, passwords, or database URLs to Git.

---

## Architecture

```
Browser -> Vercel (Next.js frontend + proxy.ts + /api rewrite)
               -> injects server-only x-warka-proxy-secret header
               -> Render (Express API + TRUST_PROXY + proxySecret middleware)
               -> Neon (PostgreSQL with TLS / sslmode=require)
```

---

## 1. Neon (PostgreSQL)

1. Create a Neon project (PostgreSQL 16) in a region close to your Render service.
2. Create a database (e.g. `warka_stocks`).
3. Copy **both** connection strings from the Neon dashboard (keep `sslmode=require` on both):
   - **Pooled URL** (uses `-pooler` hostname) — use as `DATABASE_URL` in Render runtime.
   - **Direct URL** (non-pooler hostname) — use for `prisma migrate deploy` and `pg_dump` backups (`BACKUP_DATABASE_URL`).
4. Note: Neon closes idle connections automatically. The backend pool sets `keepAlive: true`, attaches a `pool.on('error')` handler, and retries **idempotent read-only** health checks once on transient connection drops (writes are never blindly retried).

---

## 2. Render (Backend API)

1. Create a **Web Service** pointing to this repository:
   - **Root Directory:** `backend`
   - **Runtime:** Node 22
   - **Build Command:** `npm ci && npx prisma generate && npm run build`
   - **Start Command:** `npx prisma migrate deploy && node dist/server.js`
   - **Health Check Path:** `/api/v1/health/ready`
2. Set the following environment variables in Render (**names only — generate fresh random values**):
   - `NODE_ENV` (`production`)
   - `PORT` (Render supplies this automatically; default `4000` locally)
   - `DATABASE_URL` (Neon **pooled** URL with `sslmode=require`)
   - `JWT_SECRET` (random, >= 32 chars)
   - `COOKIE_SECRET` (random, >= 32 chars)
   - `PROXY_SECRET` (random, >= 32 chars — **must match** Vercel's `PROXY_SECRET`)
   - `FRONTEND_ORIGIN` (exact Vercel production origin, e.g. `https://your-app.vercel.app`)
   - `TRUST_PROXY` (start with `2` for Vercel -> Render; **verify `req.ip` after deploy** — see Section 4)
   - Optional tuning:
     - `RATE_LIMIT_WINDOW_MS`
     - `RATE_LIMIT_MAX`
     - `AUTH_RATE_LIMIT_WINDOW_MS`
     - `AUTH_RATE_LIMIT_MAX`
     - `PG_POOL_MAX`
     - `PG_IDLE_TIMEOUT_MS`
     - `PG_CONNECTION_TIMEOUT_MS`
     - `PG_STATEMENT_TIMEOUT_MS`
3. Deploy and verify `GET https://<your-render-service>/api/v1/health/ready` returns `200`.
4. Bootstrap the first **Super Admin** from the Render Shell (or a trusted machine connected to the production DB):
   ```bash
   cd backend
   npm run create-super-admin
   ```
   The command prompts for email, name, and password interactively (hidden input) and enforces the password policy.

> Do **not** run `prisma/seed.ts` in production (it refuses to run when `NODE_ENV=production`). Only run `npm run seed:demo` on staging/demo environments (in production it requires `CONFIRM_DEMO_SEED=YES` and prints generated random passwords once).

---

## 3. Vercel (Frontend)

1. Import the repository in Vercel:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Next.js
   - **Node.js Version:** 22.x
2. Set the following environment variables in Vercel (**names only**):
   - `NEXT_PUBLIC_API_URL` (`/api/v1` — **must** be set before build)
   - `BACKEND_URL` (`https://<your-render-service>.onrender.com` — server-only, **never** `NEXT_PUBLIC_`)
   - `SESSION_COOKIE_NAME` (`ws_session`)
   - `PROXY_SECRET` (**server-only**, exact same >= 32 char value as Render — **never** prefix with `NEXT_PUBLIC_`)
3. Deploy. Note that `next.config.ts` evaluates `BACKEND_URL` rewrites and Next.js inlines `NEXT_PUBLIC_API_URL` at **build time**, so redeploy after changing either.

---

## 4. Post-Deploy Verification Checklist

- [ ] **Health checks:** `GET /api/v1/health/live` and `GET /api/v1/health/ready` return `200`.
- [ ] **Proxy secret enforcement:**
  - Calling `GET https://<render-url>/api/v1/products` directly **without** `x-warka-proxy-secret` returns `403`.
  - Calling with a **wrong** `x-warka-proxy-secret` returns `403`.
  - Calling through Vercel (`https://<vercel-url>/api/v1/...`) succeeds.
  - Sending a spoofed `x-warka-proxy-secret` from a browser is stripped by `frontend/src/proxy.ts` before forwarding.
- [ ] **Verify `req.ip` on the deployed app (both paths):**
  - Hit an endpoint **through Vercel** and check Render logs for `req.ip` — confirm it matches your real client IP (not Vercel's or Render's proxy IP).
  - Hit **Render directly** with a spoofed `X-Forwarded-For: 1.2.3.4` header: confirm it is rejected (`403`) by `PROXY_SECRET`, and check whether `TRUST_PROXY` matches the exact number of reverse proxies between Vercel and Express (adjust `TRUST_PROXY` if Render logs show the wrong hop).
- [ ] **Cookie & auth flow:** Sign in as Super Admin, Business Owner, Storekeeper, and Sales Rep in a real browser; verify reload preserves the session and sign-out clears it.
- [ ] **No secrets leaked:** Confirm `PROXY_SECRET` and `BACKEND_URL` do not appear in browser network responses, client JS bundles, or Render/Vercel logs.

---

## 5. Encrypted Backups & Restore (Private Destination Required)

> **Important:** Because this repository is **public**, database backups must **never** be stored as GitHub Actions artifacts here. The temporary `db-backup.yml` workflow has been removed so no backup dump is ever scheduled or uploaded to this public repository.

Before deploying to production, choose a **private, access-controlled backup destination** (for example: a private S3-compatible bucket such as Cloudflare R2, Backblaze B2, or AWS S3 with public access blocked, lifecycle retention, and server-side + GPG encryption) and enable Neon's built-in point-in-time recovery / snapshots if available on your plan.

### Required Configuration (to set up on your private backup runner)
- `BACKUP_DATABASE_URL`: Neon **direct** connection string (with `sslmode=require`).
- `BACKUP_PASSPHRASE`: Strong passphrase used for AES-256 symmetric GPG encryption (store a copy in a password manager — backups cannot be decrypted without it).
- Private storage credentials scoped to write-only/put-object on the backup prefix (never committed to Git).

### Reference Dump & Restore Commands
1. Create an encrypted dump:
   ```bash
   STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
   pg_dump --no-owner --no-privileges "$BACKUP_DATABASE_URL" \
     | gzip -9 \
     | gpg --batch --yes --symmetric --cipher-algo AES256 --passphrase-fd 3 3<<<"$BACKUP_PASSPHRASE" \
     > "warka-stocks-${STAMP}.sql.gz.gpg"
   ```
2. Decrypt and inspect before restoring:
   ```bash
   gpg --decrypt --output backup.sql.gz warka-stocks-<timestamp>.sql.gz.gpg
   gunzip -c backup.sql.gz | head -n 40
   ```
3. Restore into a **fresh scratch database first** to test the backup:
   ```bash
   createdb warka_restore_test
   gunzip -c backup.sql.gz | psql "$RESTORE_DATABASE_URL"
   ```
4. Verify row counts and application smoke checks against the restored database before pointing production at it.
5. Delete decrypted temporary files (`shred -u backup.sql.gz` or `rm -f backup.sql.gz`).
