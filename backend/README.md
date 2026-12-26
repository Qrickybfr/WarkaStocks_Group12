# Warka Stocks Backend

Multi-tenant inventory and order management API for small businesses in Ethiopia.

## Prerequisites

- Node.js 22+
- Docker & Docker Compose (for local PostgreSQL 16)

## Setup & Run

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start PostgreSQL:
   ```bash
   docker compose up -d
   ```

3. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Update `JWT_SECRET` and `COOKIE_SECRET` in `.env` with secure random values.

4. Run database migrations and seed (once Prisma schema is added):
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start dev server with `tsx watch`
- `npm run build` — Compile TypeScript to `dist/`
- `npm test` — Run tests with Vitest
- `npm run lint` — Run ESLint
- `npm run db:migrate` — Run Prisma migrations (`prisma migrate dev`)
- `npm run db:seed` — Run Prisma seed (`tsx prisma/seed.ts`)


## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string for development/production
- `TEST_DATABASE_URL` — PostgreSQL connection string for Vitest (`warka_test`)
- `JWT_SECRET` — JWT signing secret (at least 32 characters in `production`)
- `COOKIE_SECRET` — Cookie parser secret (at least 32 characters in `production`)
- `PROXY_SECRET` — Shared server-only secret matching Vercel's `PROXY_SECRET` (required in `production`, at least 32 characters; optional locally). Direct calls without it are rejected with `403` except `/api/v1/health*`.
- `FRONTEND_ORIGIN` — Allowed CORS origin
- `PORT` — HTTP port (default `4000`)
- `NODE_ENV` — `development`, `test`, or `production`
- `TRUST_PROXY` — Express `trust proxy` hop count (defaults to `0` in dev/test and `2` in production behind Vercel + Render; set `1` behind a single reverse proxy)
- `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` — General per-IP rate limit (default `60000` ms / `300`)
- `AUTH_RATE_LIMIT_WINDOW_MS` / `AUTH_RATE_LIMIT_MAX` — Auth login/register rate limit (default `900000` ms / `10`)
- `PG_POOL_MAX` — Max `pg` pool connections (default `20`)
- `PG_IDLE_TIMEOUT_MS` — `pg` pool idle timeout in ms (default `30000`)
- `PG_CONNECTION_TIMEOUT_MS` — `pg` pool connection timeout in ms (default `5000`)
- `PG_STATEMENT_TIMEOUT_MS` — PostgreSQL `statement_timeout` in ms (default `15000`)

> **Migration note:** `prisma migrate dev` will try to `DROP` the raw-SQL indexes (`*_trgm` GIN indexes, `Product_businessId_sku_active_key`, `Product_businessId_name_active_key`, and `PasswordResetRequest_one_pending_per_user`) because they are raw SQL. Always read the generated `migration.sql` and delete any `DROP INDEX` lines for those indexes before applying.
