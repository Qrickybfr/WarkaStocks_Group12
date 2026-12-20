# Warka Stocks Backend

Multi-tenant inventory and order management API for small businesses in Ethiopia.

## Prerequisites

- Node.js 20+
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


> **Migration note:** `prisma migrate dev` will try to `DROP` the `pg_trgm` GIN indexes because they are raw SQL. Always read the generated `migration.sql` and delete any `DROP INDEX` lines for `*_trgm` indexes before applying.
