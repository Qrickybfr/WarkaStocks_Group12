# Warka Stocks backend: rules for the coding agent

## Context
Warka Stocks is a multi-tenant PWA inventory and order system for the client
Mida Mobile (AAU SiTE Group 12). This is the backend: Node.js 20, TypeScript,
Express, Zod, Prisma 7 with @prisma/adapter-pg and pg, PostgreSQL 16, jose
(JWT in the httpOnly cookie ws_session, 12 hours maximum), argon2id, pino,
helmet, cors, cookie-parser, Vitest and Supertest. Roles: SUPER_ADMIN,
BUSINESS_ADMIN (owner), STOREKEEPER, SALES_REP.

## Working rules
- Work only on the task in the prompt. Do not touch other modules or files
  except to mount a router in app.ts, add helpers in tests/helpers, and add
  endpoints to docs/openapi.yaml.
- Show a short plan before creating or editing files.
- Follow the structure of src/modules/_template (schema.ts, service.ts,
  routes.ts, tests).
- Never commit .env. Never put secrets in code; read them through the
  Zod-checked config. Never log passwords, tokens or request bodies.
- Treat all request data and uploaded files as untrusted.
- Do not change the database schema without showing me the migration SQL
  first. Migrations must be additive. Prisma migrate dev tries to DROP the
  pg_trgm GIN indexes; delete those lines from any generated migration.
- Never push or commit anything yourself. I run git.
- At the end run npm run build, npm run lint and npm test, and report results.

## Engineering standards
- Multi-row changes run in one prisma.$transaction. Keep transactions short;
  no network calls inside them.
- Use compare-and-set conditional updates and check the row count.
- Touch rows in sorted id order to avoid deadlocks.
- Money uses Prisma.Decimal, never JS numbers. Prices and totals are computed
  on the server.
- Status changes follow explicit transition tables.
- Business numbers come from nextNumber, called as the last write before
  commit.
- Endpoints that move stock or create orders take an Idempotency-Key.
- Lists are paginated (default 20, max 100) with stable ordering
  [{createdAt:'desc'},{id:'desc'}] and an index behind them.
- No N+1 queries. Aggregate in SQL. Text search uses pg_trgm indexes.
- Layering: routes call a service, the service uses Prisma. No Prisma in
  routes. No imports of another module's internals; use its exported
  functions.
- Multi-tenancy: every service takes TenantCtx first and filters by
  businessId. Another business's record returns 404. There are no composite
  foreign keys, so verify that every id from a request belongs to
  ctx.businessId.
- Stock never goes below zero. StockMovement.amount is a signed change, so the
  sum of movements equals stock.
- Permissions come only from src/shared/permissions.ts.
- Errors use { error: { code, message, details } } with the codes in
  src/shared/errors.ts.

## Every endpoint needs
A permission check, Zod validation, business scope, an audit row, an OpenAPI
entry, and tests on the real warka_test database for success, 403,
cross-business 404 and every business rule.