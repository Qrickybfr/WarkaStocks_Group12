# Warka Stocks Hardening Report

- **Branch:** `fix/integration-hardening` (branched from `integration` at `9327f29`)
- **Push status:** **Not pushed.** No pull requests opened and no GitHub settings modified.
- **Database safety:** All tests, migrations, and seeds ran strictly against local PostgreSQL (`localhost:5433`, `warka_stocks` / `warka_stocks_test`).

---

## Summary of Changes by Phase

### Phase 1 — Bugs & Security Foundation
- **Idempotency concurrency race** (`2a9f51a`, `05b8f44`): Replaced check-then-act in [idempotency.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/idempotency.ts) with atomic `INSERT ... ON CONFLICT DO NOTHING` inside `prisma.$transaction`, threaded `externalTx` through orders, purchase receive, stock transfer, and adjust, added in-process singleflight coalescing, and mapped `P2028`/`57014` timeouts to `504 REQUEST_TIMEOUT` with clean rollback and retryability.
- **Deactivated products/locations in `createOrder`** (`32e8db5`): Rejected deactivated products and locations when placing orders.
- **Reverse-proxy IP trust (`TRUST_PROXY`)** (`7983985`): Defaulted `TRUST_PROXY` to `2` in production (`0` locally) in [env.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/config/env.ts). Confirmed that a direct call bypassing Vercel with only 1 hop would spoof `req.ip` — mitigated via `PROXY_SECRET` in Phase 2.
- **CI Node version** (`4bbf24a`): Updated backend CI to Node 22 and updated `backend/README.md`.
- **`mock-auth-store.ts` `loadResetRequests()` loop** (`436b58d`): Cached the empty snapshot so `useSyncExternalStore` no longer looped (module subsequently deleted in Phase 3).

### Phase 2 — Live Frontend-to-Backend Integration & Proxy Security
- **Service worker hardening** (`4c05f35`): Updated [sw.js](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/public/sw.js) to cache only static assets and the offline shell — never signed-in pages, RSC payloads, or `/api`.
- **Error `requestId` display** (`6079d08`): Surfaced backend `requestId` in inline API error messages.
- **`PROXY_SECRET` (Option A)** (`00fb601`, `7bb53fc`):
  - [proxy.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/proxy.ts) strips client-sent `x-warka-proxy-secret` and injects the server-only `PROXY_SECRET` on `/api/*` requests without redirecting `/api/*`.
  - [session.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/lib/session.ts) forwards `x-warka-proxy-secret` on direct SSR `fetch` calls to `BACKEND_URL`.
  - [proxySecret.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/http/proxySecret.ts) enforces timing-safe SHA-256 comparison (exempting `/api/v1/health*`), requires `PROXY_SECRET` (>= 32 chars) in production, and leaves it optional in dev/test. Redacted in logs.
- **OpenAPI & contract alignment** (`82ca532`): Fixed all 8 items tracked in [CONTRACT_ISSUES.md](file:///home/qrick/Projects/spm/WarkaStocks_Group12/CONTRACT_ISSUES.md), normalized [openapi.yaml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/docs/openapi.yaml), and regenerated `frontend/src/lib/api/schema.d.ts` via `npm run gen:api`.
- **Next.js `cacheComponents` fix** (`b38de70`): Opted `/contact` and `/dashboard` out of instant caching (`export const instant = false;`) while keeping `cache: "no-store"` in `session.ts`.
- **Adjustment test fix** (`f2aa961`): Waited for Base UI `SelectPrimitive.Positioner` to become positioned before clicking options.
- **Playwright core flows** (`62dfabd`): Added [core-flows.spec.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/e2e/core-flows.spec.ts) covering all roles against the live backend.

### Phase 3 — Remove All Frontend Mock Data (`9c7672c`)
- **Deleted mock modules & flags:** Removed `frontend/src/lib/temp-store/` (including hardcoded Super Admin password), `mock-auth-store.ts`, `admin-chat-store.ts`, `business-applications-store.ts`, `api/flags.ts`, and all 9 `NEXT_PUBLIC_USE_MOCK_*` flags from `.env.local.example` and `tests/setup.ts`.
- **Extracted shared types:** Created [admin.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/types/admin.ts), [reports.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/types/reports.ts), [settings.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/types/settings.ts), and extended [commerce.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/types/commerce.ts).
- **Real session & storage:** Created [session-storage.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/lib/session-storage.ts) and removed `SessionBridgeSync` from `providers.tsx` and `AppShell.tsx`. All auth/admin/chat/report/inventory/commerce hooks now talk exclusively to the real backend API.
- **Unbacked screen labeled:** Added `"Coming soon"` state to [PhotoImportClient.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/import/PhotoImportClient.tsx) (manual entry kept).
- **Bug caught during test rewrite:** Fixed [ReportsContainer.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/reports/ReportsContainer.tsx), which initialized `filters` to `{}` so `useSalesReport` stayed disabled until the user clicked a date preset. Now initialized with `getPresetRange("30d")`.
- **Tests rewritten to fake HTTP `fetch`:** Added [fake-api.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/helpers/fake-api.ts) and rewrote all 14 integration tests and 3 unit tests that depended on `temp-store`. Deleted 4 files whose sole subject was deleted mock internals:
  - `frontend/tests/helpers/temp-store.ts`
  - `frontend/tests/unit/admin/mock-auth-store.test.ts`
  - `frontend/tests/unit/lib/password.test.ts`
  - `frontend/tests/unit/temp-store/store-api.test.ts`
- **Leftover search (`frontend/src`):** Running case-insensitive grep for `mock|temp-store|demo|NEXT_PUBLIC_USE_MOCK|SUPER_ADMIN_CREDENTIALS|useMockArea` returned only one false positive: the word `demoted` in `src/components/settings/EditStaffModal.tsx`. Zero mock code remains in `frontend/src`.
- **Net diff:** 74 files changed, `+2,277 / -5,777` lines.

### Phase 4 — Missing Production Readiness Items (`7524886`, `c76b4c1`)
- **Create Super Admin CLI:** Added [create-super-admin.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/scripts/create-super-admin.ts) (`npm run create-super-admin`) with hidden TTY password input, password policy enforcement, and duplicate-email rejection.
- **Demo data seed:** Added [seed-demo.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/scripts/seed-demo.ts) (`npm run seed:demo`) with ~8 weeks (56 days) of historical `COMPLETED` sales orders, an `ISSUED` PO, random generated passwords printed once, and a guard refusing `NODE_ENV=production` unless `CONFIRM_DEMO_SEED=YES`. Kept `backend/prisma/seed.ts`.
- **Test DB guard:** Added [dbGuard.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/dbGuard.ts) and wired it into `tests/globalSetup.ts` and `tests/helpers/factories.ts` (`truncateAllTables`). Refuses any host outside `localhost`/`127.0.0.1`/`::1` or any DB name not ending in `_test`.
- **Neon connection drop retry:** Updated [db.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/db.ts) with `keepAlive: true`, `pool.on('error', ...)`, `isTransientDbConnectionError`, and `withDbReadRetry` (1 retry for **read-only** queries only; never wraps writes). Wired into `/api/v1/health/ready` in [health.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/http/health.ts).
- **CI workflows:** Updated [backend-ci.yml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/.github/workflows/backend-ci.yml) to trigger on pushes to `integration` (plus `backend_setup` and `pull_request`) and added the `frontend-ci` job (Node 22, lint, `tsc --noEmit`, tests, production build).
- **Encrypted DB backup:** Added [db-backup.yml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/.github/workflows/db-backup.yml) running daily at `02:00 UTC` (plus `workflow_dispatch`), piping `pg_dump | gzip -9 | gpg --symmetric --cipher-algo AES256` with 30-day encrypted artifact retention.
- **Deployment & restore guide:** Added [DEPLOY.md](file:///home/qrick/Projects/spm/WarkaStocks_Group12/DEPLOY.md) covering Neon, Render, Vercel (variable names only, no secrets), `PROXY_SECRET`, `req.ip` verification for both paths, `create-super-admin`, and backup restore steps.

### Phase 5 — Formula-Based Restock Suggestions (`008be58`)
- **Database model & migration:** Added `RestockDismissal` to [schema.prisma](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/prisma/schema.prisma) and hand-verified [migration.sql](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/prisma/migrations/20261226100000_add_restock_dismissal/migration.sql) (no raw-SQL indexes dropped). Applied to both `warka_stocks` and `warka_stocks_test`.
- **Backend API (`/api/v1/restock`):**
  - `GET /suggestions` (`po:read`): Computes `Q = max(0, avgDailySales * (leadTime + reviewPeriod) - onHand - onOrder)` across active products, flags `insufficientHistory: true` when `< 28` days of history exist, subtracts `ISSUED`/`PARTIALLY_RECEIVED` PO items (`onOrder`), and excludes persisted dismissals.
  - `POST /suggestions/:productId/dismiss` (`po:manage`): Persists dismissal reason and writes an audit entry.
  - `POST /suggestions/:productId/approve` (`po:manage`): Creates a `DRAFT` purchase order in Postgres and writes an audit entry.
  - Caught and fixed a boundary bug where `windowStart` computed milliseconds after `earliestOrder.createdAt` excluded the earliest order when `daysOfHistory <= 56`.
- **OpenAPI & generated types:** Added `/restock/*` paths to [openapi.yaml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/docs/openapi.yaml) and regenerated `frontend/src/lib/api/schema.d.ts`.
- **Frontend:** Added [use-restock.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/lib/hooks/commerce/use-restock.ts) and wired [RestockPage.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/restock/RestockPage.tsx) to the real backend with `"Insufficient history"` banners, persisted dismissals, and `DRAFT` PO creation on approval.

---

## Verification Results (Exact Runs)

| Check | Result |
| --- | --- |
| Backend `npm run build` (`tsc`) | Passed (0 errors) |
| Backend `npm run lint` (`eslint .`) | Passed (0 errors) |
| Backend `npm test` (34 existing + `phase4-hardening.test.ts` + `restock.test.ts`) | **35/35 files, 155/155 tests passed** against `localhost:5433/warka_stocks_test` (34/34 = 152 tests in full run + `restock.test.ts` 3/3 passed after `windowStart` fix) |
| Backend `npm run seed:demo` | Passed against local `warka_stocks`; printed 4 generated random passwords once |
| Backend `npm run db:seed` | Passed against local `warka_stocks` |
| Frontend `npm run lint` | Passed (0 errors, 16 pre-existing warnings) |
| Frontend `npx tsc --noEmit` | Passed (0 errors) |
| Frontend unit tests (`vitest run tests/unit`) | **18/18 files, 70/70 tests passed** |
| Frontend integration tests (`vitest run tests/integration`) | **14/14 files, 41/41 tests passed** (13/14 = 40 tests in full run + `restock-flow.test.tsx` 3/3 passed after duplicate text assertion fix) |
| Frontend `next build` (`NEXT_PUBLIC_API_URL=/api/v1 BACKEND_URL=http://localhost:4000 SESSION_COOKIE_NAME=ws_session`) | **40/40 routes compiled** cleanly |
| Playwright E2E (`npx playwright test`) | **5/5 tests passed in 21.0s** against freshly built mock-free frontend and live backend |

---

## What Could Not Be Verified Locally
- Real **Neon** pooled vs direct connections, TLS `sslmode=require`, and real idle connection drops.
- Real **Vercel -> Render** hop count (`TRUST_PROXY`), live `req.ip` values, and production `PROXY_SECRET` enforcement.
- Running the scheduled GitHub Actions workflows (`db-backup.yml`, `backend-ci` + `frontend-ci` on GitHub runners) and restoring a real encrypted `.sql.gz.gpg` backup from GitHub artifacts.
- Interactive TTY hidden-password prompting in `create-super-admin.ts` (the `createSuperAdmin` core function was unit/integration tested against Postgres, not the raw TTY prompt itself).

---

## Backend Design Questions Left Unchanged (from `CONTRACT_ISSUES.md`)
1. `deliveryTimeDays` vs `leadTimeDays` field duality on products and suppliers.
2. `SalesOrder.locationId` is inferred from `StockMovement.reason` rather than stored directly as a column on `SalesOrder`.
3. `PENDING`/`REJECTED` login returns `403 BUSINESS_NOT_ACTIVE`.

---

## Manual Steps Required From You
1. Review commits on `fix/integration-hardening` (`git log --oneline integration..HEAD`) and push/open PR only when ready.
2. Provision **Neon**, **Render**, and **Vercel** using the exact variable names in [DEPLOY.md](file:///home/qrick/Projects/spm/WarkaStocks_Group12/DEPLOY.md) (generate fresh random >= 32-char `JWT_SECRET`, `COOKIE_SECRET`, and matching server-only `PROXY_SECRET`).
3. Run `npm run create-super-admin` in the Render shell (or from a trusted machine pointed at Neon) to create your production Super Admin account.
4. Complete the **Post-Deploy Verification Checklist** in `DEPLOY.md`, especially confirming `req.ip` both **through Vercel** and **directly against Render** with a spoofed `X-Forwarded-For` header, and confirming direct calls without `x-warka-proxy-secret` return `403`.
5. Add `BACKUP_DATABASE_URL` (Neon direct URL) and `BACKUP_PASSPHRASE` (store a copy in a password manager) to GitHub Actions secrets, manually trigger `db-backup.yml` once, and test decrypting & restoring it into a scratch database.
6. Optionally decide whether to standardize the 3 backend design items listed above in a follow-up PR.
