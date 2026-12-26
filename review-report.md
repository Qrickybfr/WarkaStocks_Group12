# Review Hardening Report (`fix/integration-hardening`)

- **Branch:** `fix/integration-hardening` (base before this pass: `cde7701`)
- **Push status:** **Not pushed.**
- **Database safety:** All tests, migrations, and seeds ran strictly against local PostgreSQL (`localhost:5433`, `warka_stocks` / `warka_stocks_test`).

---

## Fixes Completed

### 1. Frontend CI: Run `npx next typegen` before `npx tsc --noEmit`
- **Change:** Added a `Generate Next.js types` step running `npx next typegen` immediately before `npx tsc --noEmit` in [.github/workflows/backend-ci.yml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/.github/workflows/backend-ci.yml).
- **Test:** Added [ci-workflow.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/unit/ci-workflow.test.ts) asserting `npx next typegen` precedes `npx tsc --noEmit` in the `frontend-ci` job.
- **Fresh-clone verification:** Verified on a fresh `git clone --no-hardlinks` with no `frontend/next-env.d.ts` and no `frontend/.next` directory (and again during the clean run after `rm -rf next-env.d.ts .next`). Both `npx next typegen` and `npx tsc --noEmit` exited `0` and generated `next-env.d.ts` and `.next/types/`.

### 2. Restock Dismissals: View and Restore Dismissed Suggestions
- **Backend:**
  - Added `GET /api/v1/restock/dismissals` (`po:read`) returning dismissed suggestions with `sku`, `productName`, `reason`, `dismissedBy`, `dismissedByName`, and `dismissedAt` in [routes.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/routes.ts), [schema.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/schema.ts), and [service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/service.ts).
  - Added `DELETE /api/v1/restock/suggestions/:productId/dismiss` (`po:manage`) to restore a dismissed suggestion inside a transaction with tenant scoping, `404` when absent, and audit log entry `restock.restore`.
  - Updated [openapi.yaml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/docs/openapi.yaml) and regenerated [schema.d.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/lib/api/schema.d.ts).
- **Frontend:**
  - Added `useDismissedRestockSuggestions` and `useRestoreRestockSuggestion` in [use-restock.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/lib/hooks/commerce/use-restock.ts) and invalidated the dismissals query on dismiss/restore.
  - Added `Open (N)` / `Dismissed (N)` tabs to [RestockPage.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/restock/RestockPage.tsx) showing dismissed items with reason, user, date, and a `Restore` button for `BUSINESS_ADMIN`.
  - Updated [fake-api.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/helpers/fake-api.ts) to support dismissal metadata, listing, and restore.
- **Tests:**
  - Backend: [restock.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/restock.test.ts) verifies RBAC (`SALES_REP` 403, `STOREKEEPER` read-only 200/403), tenant isolation (404), listing metadata, restoring back to open suggestions, and repeat-restore 404.
  - Frontend: [restock-flow.test.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/integration/restock/restock-flow.test.tsx) verifies dismissing a suggestion, viewing it with its reason on the `Dismissed (1)` tab, restoring it, and seeing it return under `Open (1)`.

### 3. Restock Approve: Prevent Duplicate Draft Purchase Orders
- **Backend:**
  - Added `DRAFT_PO_EXISTS` to `ERROR_CODES` in [errors.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/errors.ts).
  - In `approveRestockSuggestion` ([service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/service.ts)), acquired a transaction-scoped PostgreSQL advisory lock (`pg_advisory_xact_lock(hashtext('restock_approve:<businessId>:<productId>'))`) and checked for an existing `DRAFT` PO containing the product. Duplicate or concurrent approvals fail with `409 DRAFT_PO_EXISTS`, returning the existing PO's `id` and `poNumber`.
  - Extended `GET /api/v1/restock/suggestions` to include `existingDraftPo: { id, poNumber, poNo } | null` per suggestion.
  - Updated [openapi.yaml](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/docs/openapi.yaml) and regenerated [schema.d.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/lib/api/schema.d.ts).
- **Frontend:**
  - In [RestockPage.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/src/components/restock/RestockPage.tsx), added a synchronous `approvingRef` guard against rapid double clicks, displayed a `Draft PO <poNo> already exists` notice with a link to `/purchases/<id>`, disabled the button (`Draft exists`) when a draft PO already exists, and refetched suggestions on approve errors (e.g. `409` from another tab).
- **Tests:**
  - Backend: [restock.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/restock.test.ts) fires concurrent `Promise.all` approve requests and asserts strictly one `201` and one `409 DRAFT_PO_EXISTS` with exactly 1 draft PO in DB, tests repeat approval returns `409`, and verifies `existingDraftPo` is returned by `GET /suggestions`.
  - Frontend: [restock-flow.test.tsx](file:///home/qrick/Projects/spm/WarkaStocks_Group12/frontend/tests/integration/restock/restock-flow.test.tsx) double-clicks `Create draft PO`, asserts only 1 PO is created, and verifies the `Draft PO PO-0001 already exists` notice, view link, and disabled `Draft exists` button.

### 4. Neon Retry: Apply One Retry to Safe Real-Request Reads
- **Change:** Applied `withDbReadRetry` strictly to idempotent read-only queries used by real requests (never writes or transactions):
  - Auth middleware: [middleware.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/auth/middleware.ts) (`requireAuth` user lookup)
  - Auth: [auth/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/auth/service.ts) (`getMe`)
  - Business: [business/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/business/service.ts) (`getBusinessProfile`, `getInventorySettings`)
  - Customers: [customers/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/customers/service.ts) (`listCustomers`, `getCustomerById`)
  - Suppliers: [suppliers/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/suppliers/service.ts) (`listSuppliers`, `getSupplierById`)
  - Locations: [locations/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/locations/service.ts) (`listLocations`)
  - Users: [users/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/users/service.ts) (`listUsers`)
  - Orders: [orders/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/orders/service.ts) (`listOrders`, `getOrderById`)
  - Purchases: [purchases/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/purchases/service.ts) (`listPurchaseOrders`, `getPurchaseOrderById`)
  - Stock: [stock/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/stock/service.ts) (`listStock`, `listMovements`)
  - Products: [products/routes.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/products/routes.ts) (`listProducts`) and [products/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/products/service.ts) (`listCategories`)
  - Dashboard: [dashboard/routes.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/dashboard/routes.ts) (`getSummary`)
  - Reports: [reports/routes.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/reports/routes.ts) (`salesReport`, `stockReport`, `businessReport`)
  - Restock: [restock/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/restock/service.ts) (`getRestockSuggestions`, `listDismissedRestockSuggestions`)
  - Admin businesses: [admin-businesses/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/admin-businesses/service.ts) (`listBusinesses`, `getAdminDashboard`, `listPasswordResetRequests`)
  - Chat: [chat/service.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/modules/chat/service.ts) (`pollMessages`, `listAdminThreads`, `getAdminThread`)
- **Test fix:** Updated the `../db` mock in [auth.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/auth/auth.test.ts) to export `withDbReadRetry`.
- **Tests:** Added HTTP-level tests in [phase4-hardening.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/tests/phase4-hardening.test.ts) proving:
  - A transient `57P01` drop on both `requireAuth` (`prisma.user.findUnique`) and `GET /api/v1/customers` (`prisma.customer.findMany`) retries once and succeeds with `200` (2 calls each).
  - A transient `57P01` drop inside a write/transaction (`POST /api/v1/customers` / `prisma.$transaction`) is never retried (1 call, returns `500`).

### 5. Seed Script Guards (`prisma/seed.ts` and `seed-demo.ts`)
- **Change:** Centralized URL host validation in [dbGuard.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/shared/dbGuard.ts):
  - `isLocalDatabaseHost`: allows only `localhost`, `127.0.0.1`, `::1`, `[::1]`, and rejects non-local libpq `?host=` query parameters.
  - `assertSafeDevSeedDatabaseUrl` (called by [seed.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/prisma/seed.ts)): refuses `NODE_ENV=production` and refuses **any** non-local host regardless of `NODE_ENV` or any override/confirmation flag.
  - `assertCanRunDemoSeed` (re-exported and called by [seed-demo.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/src/scripts/seed-demo.ts)): refuses any non-local host by default regardless of `NODE_ENV` (and refuses `NODE_ENV=production` even locally) unless `CONFIRM_DEMO_SEED=YES` is explicitly set (exact uppercase match).
- **Tests:** Added unit tests and CLI subprocess tests in [phase4-hardening.test.ts](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/tests/phase4-hardening.test.ts) confirming both guard functions and verifying that spawning `tsx prisma/seed.ts` and `tsx src/scripts/seed-demo.ts` with a non-local `DATABASE_URL` and `NODE_ENV=development` exits non-zero with a non-local error.

---

## Single Clean Run Verification Totals

| Check | Result |
| --- | --- |
| Backend `npm run build` (`tsc`) | Passed (0 errors) |
| Backend `npm run lint` (`eslint .`) | Passed (0 errors) |
| Backend `npm test` (`localhost:5433/warka_stocks_test`) | **35/35 files, 163 passed, 0 failed, 0 skipped** |
| Frontend `npm run lint` | Passed (0 errors, 16 warnings) |
| Frontend `npx next typegen` + `npx tsc --noEmit` (clean, no `next-env.d.ts` or `.next`) | Passed (0 errors) |
| Frontend `npm run test:unit` | **20/20 files, 78 passed, 0 failed, 0 skipped** |
| Frontend `npm run test:integration` | **14/14 files, 43 passed, 0 failed, 0 skipped** |
| Frontend `npm run build` | Passed (0 errors) |
| Local DB `npx prisma migrate deploy` | Passed (13 migrations, no pending) |
| Local DB `npm run db:seed` | Passed (`localhost:5433/warka_stocks`) |
| Playwright E2E (`npx playwright test`) | **6 passed, 0 failed, 0 skipped (31.6s)** |

---

## Notes / Anything Not Fixed

- All 5 requested fixes are implemented and verified.
- Also updated `FRONTEND_ORIGIN` to `http://localhost:3000` in [backend/.env.example](file:///home/qrick/Projects/spm/WarkaStocks_Group12/backend/.env.example).
- Note on `backend/src/modules/reports/service.ts` CSV streaming endpoints (`streamSalesCsv`, `streamStockCsv`): not wrapped in `withDbReadRetry` because once response headers/chunks begin streaming, retrying mid-stream would corrupt the CSV output.
- Pre-existing 16 frontend ESLint warnings remain untouched (out of scope).
- Note: `backend/docs/api-samples.json` was regenerated with new random IDs/timestamps by the smoke test during the clean run and restored so it does not pollute `changes.patch`.
- Prior deferred deployment items (Neon/Render/Vercel provisioning, private backup destination, live `TRUST_PROXY`/`PROXY_SECRET` check, data-residency review) remain out of scope locally.
