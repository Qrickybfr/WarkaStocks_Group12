# Testing M8 (Dashboard, Reports, CSV Export)

M8 integration tests run against a real PostgreSQL database whose name **must** end with `_test`. The fixture (`testing/m8-fixture.ts`) refuses to run otherwise, so the dev database (`warka_stocks`) is never modified.

## 1. Create the `_test` database

Start PostgreSQL (`docker compose up -d` in `backend/`), then create `warka_stocks_test`:

```bash
psql "postgresql://warka:warka_dev_password@localhost:5433/postgres" \
  -c "CREATE DATABASE warka_stocks_test;"
```

Or with Node (when `psql` is not installed):

```bash
node -e "const {Client}=require('pg'); const c=new Client({connectionString:'postgresql://warka:warka_dev_password@localhost:5433/postgres'}); c.connect().then(()=>c.query('CREATE DATABASE warka_stocks_test')).then(()=>c.end());"
```

## 2. Apply Prisma migrations to `warka_stocks_test`

```bash
cd backend
DATABASE_URL="postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public" \
  npx prisma migrate deploy
```

## 3. Set `TEST_DATABASE_URL` and run the M8 tests

```bash
cd backend
TEST_DATABASE_URL="postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public" \
  npx vitest run src/modules/dashboard src/modules/reports
```

If `TEST_DATABASE_URL` is omitted, M8 test files automatically default to `postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public` (unless `DATABASE_URL` already points to a `*_test` database).

## 4. What CI needs

Before running `npm test` in CI:
1. Provision a PostgreSQL 16 service container.
2. Create a database ending with `_test` (e.g. `warka_stocks_test`).
3. Export `DATABASE_URL` and `TEST_DATABASE_URL` pointing to that `*_test` database.
4. Run `npx prisma generate` and `npx prisma migrate deploy`.
5. Run `npm run build` and `npm test`.

M8 tests use unique run prefixes and tracked-ID cleanup (never whole-table `deleteMany()`), so they are safe to run in parallel and in any order.
