# Warka Stocks Hardening Report

- **Branch:** `fix/integration-hardening` (branched from `integration` at `9327f29`)
- **Push status:** **Not pushed.** No pull requests opened and no GitHub settings modified.
- **Database safety:** All tests, migrations, and seeds ran strictly against local PostgreSQL (`localhost:5433`, `warka_stocks` / `warka_stocks_test`).

---

## Local Setup From a Fresh Clone (Tested)

1. **Start PostgreSQL 16 (port `5433`)**
   ```bash
   cd backend
   docker compose up -d
   ```
   Create the test database once if running backend tests:
   ```bash
   createdb -h localhost -p 5433 -U warka warka_stocks_test
   ```
2. **Create local env files (never commit `.env` files)**
   - Copy `backend/.env.example` to `backend/.env` and set local `JWT_SECRET` (>= 32 chars), `COOKIE_SECRET`, and `FRONTEND_ORIGIN="http://localhost:3000"`. Leave `PROXY_SECRET` unset locally and keep `TRUST_PROXY=0`.
   - Copy `frontend/.env.local.example` to `frontend/.env.local` (`NEXT_PUBLIC_API_URL=/api/v1`, `BACKEND_URL=http://localhost:4000`, `SESSION_COOKIE_NAME=ws_session`).
3. **Install backend deps, generate Prisma Client, run migrations, and seed**
   ```bash
   cd backend
   npm ci
   npx prisma generate
   npx prisma migrate deploy
   npm run db:seed      # fixed dev accounts (Password123!)
   npm run seed:demo    # adds demo business with 56 days of sales history; prints random passwords once
   ```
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
   > Note: `backend/prisma.config.ts` requires `DATABASE_URL` to be set before `npx prisma generate`, and `db:seed` / `seed:demo` require `JWT_SECRET`, `COOKIE_SECRET`, and `FRONTEND_ORIGIN` (loaded automatically from `backend/.env`).

---

## Summary of Changes by Phase

### Phase 1 — Bugs & Security Foundation
- **Idempotency concurrency race** (`2a9f51a`, `05b8f44`): Replaced check-then-act in [idempotency.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/idempotency.ts) with atomic `INSERT ... ON CONFLICT DO NOTHING` inside `prisma.$transaction`, threaded `externalTx` through orders, purchase receive, stock transfer, and adjust, added in-process singleflight coalescing, and mapped `P2028`/`57014` timeouts to `504 REQUEST_TIMEOUT` with clean rollback and retryability.
- **Deactivated products/locations in `createOrder`** (`32e8db5`): Rejected deactivated products and locations when placing orders.
- **Reverse-proxy IP trust (`TRUST_PROXY`)** (`7983985`): Defaulted `TRUST_PROXY` to `2` in production (`0` locally) in [env.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/config/env.ts).
- **CI Node version** (`4bbf24a`): Updated backend CI to Node 22 and updated `backend/README.md`.
- **`mock-auth-store.ts` `loadResetRequests()` loop** (`436b58d`): Cached empty snapshot (module deleted in Phase 3).

### Phase 2 — Live Frontend-to-Backend Integration & Proxy Security
- **Service worker hardening** (`4c05f35`): Updated [sw.js](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/public/sw.js) to cache only static assets and the offline shell — never signed-in pages, RSC payloads, or `/api`.
- **Error `requestId` display** (`6079d08`): Surfaced backend `requestId` in inline API error messages.
- **`PROXY_SECRET` (Option A)** (`00fb601`, `7bb53fc`): Stripped client-sent `x-warka-proxy-secret` and injected server-only `PROXY_SECRET` in `frontend/src/proxy.ts` and `frontend/src/lib/session.ts`; enforced timing-safe comparison in `backend/src/shared/http/proxySecret.ts` (required in production, optional locally).
- **OpenAPI & contract alignment** (`82ca532`): Fixed all 8 items tracked in [CONTRACT_ISSUES.md](file:///home/qrick/Projects/spm/WarkaStocks_Group12/CONTRACT_ISSUES.md), normalized [openapi.yaml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/docs/openapi.yaml), and regenerated `frontend/src/lib/api/schema.d.ts`.
- **Next.js `cacheComponents` fix** (`b38de70`): Opted `/contact` and `/dashboard` out of instant caching (`export const instant = false;`).
- **Adjustment test fix** (`f2aa961`): Waited for Base UI `SelectPrimitive.Positioner` before clicking options.
- **Playwright core flows** (`62dfabd`): Added [core-flows.spec.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/e2e/core-flows.spec.ts).

### Phase 3 — Remove All Frontend Mock Data (`9c7672c`)
- Deleted `frontend/src/lib/temp-store/`, `mock-auth-store.ts`, `admin-chat-store.ts`, `business-applications-store.ts`, `api/flags.ts`, and all 9 `NEXT_PUBLIC_USE_MOCK_*` flags.
- Extracted shared types into `frontend/src/types/{admin,reports,settings,commerce}.ts`.
- Added `"Coming soon"` state to [PhotoImportClient.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/import/PhotoImportClient.tsx) (manual entry kept).
- Fixed [ReportsContainer.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/reports/ReportsContainer.tsx) to initialize filters with `getPresetRange("30d")`.
- Replaced mock-store tests with [fake-api.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/helpers/fake-api.ts) and deleted 4 files whose sole subject was deleted mock internals (`frontend/tests/helpers/temp-store.ts`, `frontend/tests/unit/admin/mock-auth-store.test.ts`, `frontend/tests/unit/lib/password.test.ts`, `frontend/tests/unit/temp-store/store-api.test.ts`).

### Phase 4 — Production Readiness Items (`7524886`, `c76b4c1`)
- Added [create-super-admin.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/scripts/create-super-admin.ts), [seed-demo.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/scripts/seed-demo.ts), [dbGuard.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/dbGuard.ts), and Neon read-only retry in [db.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/db.ts).
- Updated [backend-ci.yml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/.github/workflows/backend-ci.yml) to trigger on `integration` and include `frontend-ci`.
- Added [DEPLOY.md](file:///home/qrick/Projects/spm/WarkaStocks_Group12/DEPLOY.md).

### Phase 5 — Formula-Based Restock Suggestions (`008be58`)
- Added `RestockDismissal` model and migration (`20261226100000_add_restock_dismissal`), backend `/api/v1/restock` module, OpenAPI definitions, and wired [RestockPage.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/restock/RestockPage.tsx).

### Phase 6 — Review Hardening Follow-up
- **Backup workflow removed (public repo safety):** Deleted `.github/workflows/db-backup.yml` so backups are never scheduled or uploaded as artifacts in this public repository; updated [DEPLOY.md](file:///home/qrick/Projects/spm/WarkaStocks_Group12/DEPLOY.md) to state that a private backup destination must be chosen before deploying.
- **Restored deleted test coverage:**
  - [users.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/users/users.test.ts): unique policy-compliant temporary passwords, case-insensitive duplicate email (`409 DUPLICATE_EMAIL`), login with initial temp password (`mustChangePassword: true`), password reset rejecting old password and invalidating pre-reset session cookies (after advancing past 1s JWT `iat` granularity), and login succeeding with the new temp password.
  - [auth.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/auth/auth.test.ts): every `passwordPolicySchema` rule (length < 10, uppercase, lowercase, digit, symbol) tested on both `/change-password` and `/change-temp-password`.
  - [purchases.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/purchases/purchases.test.ts): cancelling an `ISSUED` PO is final and attempting to receive a `CANCELLED` PO returns `409 PO_NOT_RECEIVABLE`.
  - [password-policy.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/unit/lib/password-policy.test.ts): frontend `passwordPolicySchema` and `changePasswordSchema` unit tests.
- **Fresh-clone test env defaults:** Added `vi.hoisted(...)` test env setup to [phase4-hardening.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/tests/phase4-hardening.test.ts) and [restock.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/restock.test.ts) so the backend test suite runs cleanly without a local `.env` file.
- **Manual screen audit fixes:**
  - Moved `<StockProvider>` from root [providers.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/app/providers.tsx) into authenticated [layout.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/app/(app)/layout.tsx) to stop public/unauthenticated pages (`/`, `/contact`, `/login`, `/forgot-password`, `/register-business`, `/offline`, `/forbidden`) from firing `GET /api/v1/auth/me` and logging `401` console errors.
  - Fixed [RestockPage.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/restock/RestockPage.tsx) to clear stale action/error state when switching between `Approve` and `Dismiss`, and to disable `Create draft PO` with guidance when no suppliers exist. Added regression test in [restock-flow.test.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/integration/restock/restock-flow.test.tsx).
  - Replaced raw CUID `<h1>` titles on `/customers/[id]` and `/purchases/[id]` with `"Customer details"` and `"Purchase order details"`.
  - Added Playwright E2E test #6 in [core-flows.spec.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/e2e/core-flows.spec.ts) asserting zero `/auth/me` 401s on `/` and `/login`, `"Coming soon"` on `/ai/import`, and `/ai/restock` loading cleanly.

---

## Final Clean Run Totals (Single Run)

| Check | Result |
| --- | --- |
| Backend `npm ci` + `npx prisma generate` | Passed |
| Backend `npm run build` (`tsc`) | Passed (0 errors) |
| Backend `npm run lint` (`eslint .`) | Passed (0 errors) |
| Backend `npm test` (against `localhost:5433/warka_stocks_test`) | **35/35 files, 158 passed, 0 failed, 0 skipped** |
| Local DB `npx prisma migrate deploy` | Passed (13 migrations, no pending) |
| Local DB `npm run db:seed` & `npm run seed:demo` | Passed against `localhost:5433/warka_stocks` |
| Frontend `npm ci` | Passed (0 vulnerabilities) |
| Frontend `npm run lint` | Passed (0 errors, 16 warnings) |
| Frontend `npx tsc --noEmit` | Passed (0 errors) |
| Frontend `npm run test:unit` | **19/19 files, 77 passed, 0 failed, 0 skipped** |
| Frontend `npm run test:integration` | **14/14 files, 42 passed, 0 failed, 0 skipped** |
| Frontend `npm run build` | Passed (0 errors) |
| Playwright E2E (`npx playwright test`) | **6 passed, 0 failed, 0 skipped (20.0s)** |

---

## Deferred Items (Not Done Locally / Out of Scope Now)
- **Deployment (Neon, Render, Vercel):** **Deferred.** No accounts created and no public URLs tested.
- **Backup restore test (encrypted dump from a private destination):** **Deferred.** A private backup destination must be chosen before deploying (GitHub Actions artifact workflow removed because the repo is public).
- **Online IP / `TRUST_PROXY` / `PROXY_SECRET` live check:** **Deferred.** Must be verified after deploying behind Vercel and Render (`req.ip` both through Vercel and directly against Render with spoofed `X-Forwarded-For`).
- **Data-residency rule (NFR-31):** **Deferred.** Cloud region selection and compliance review remain open until hosting is provisioned.

---

## Backend Design Decisions Left Unchanged (from `CONTRACT_ISSUES.md`)
1. `deliveryTimeDays` vs `leadTimeDays` field duality on products and suppliers.
2. `SalesOrder.locationId` is inferred from `StockMovement.reason` rather than stored directly as a column on `SalesOrder`.
3. `PENDING`/`REJECTED` login returns `403 BUSINESS_NOT_ACTIVE` on business routes (see `CONTRACT_ISSUES.md` item 3).
