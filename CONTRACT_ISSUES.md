# Contract Issues & Mismatches

Audit comparing `backend/docs/openapi.yaml`, the live Express backend routes/schemas, and the Next.js frontend API client/mappers (branch `fix/integration-hardening`, base `9327f29`).

## Recorded Issues

### 1. Duplicate & double-prefixed paths in `backend/docs/openapi.yaml`
- **Status:** **OPEN**
- **Area:** OpenAPI spec (`servers: [{ url: /api/v1 }]`)
- **Contract issue:** 26 path entries repeat `/api/v1/...` even though `servers` already sets `/api/v1`. This creates duplicate definitions for `/orders`, `/suppliers`, `/purchase-orders`, `/purchase-orders/{id}`, `/purchase-orders/{id}/issue`, `/purchase-orders/{id}/receive`, `/purchase-orders/{id}/cancel`, `/dashboard/summary`, `/reports/sales`, and `/reports/stock`.
- **Actual behavior:** Express mounts every router under `/api/v1/...`; frontend `buildApiUrl()` strips duplicate `/api/v1` prefixes so browser calls hit `/api/v1/<resource>`.
- **What breaks if it stays open:** Regenerating `src/lib/api/schema.d.ts` with `openapi-typescript` produces duplicate/wrong path keys (e.g. `/api/v1/orders` instead of `/orders`), so typed API clients or third-party contract tests/generators target non-existent URLs or silently drift between the two duplicate definitions.

### 2. `POST /api/v1/stock/adjust` request body mismatch
- **Status:** **OPEN**
- **Area:** Stock (`backend/src/modules/stock/schema.ts` vs `openapi.yaml`)
- **Spec (`openapi.yaml` lines 410-416):** `{ productId, locationId, mode: "SET_COUNT" | "DAMAGE" | "CORRECTION", value, reason }`
- **Actual backend & frontend (`use-stocks.tsx`):** `{ productId, locationId, type: "COUNT" | "DAMAGE", quantity, reason }`
- **What breaks if it stays open:** Any consumer or Phase 3 type-migration using `schema.d.ts` for `/stock/adjust` will send `mode`/`value` instead of `type`/`quantity`, causing every stock adjustment request to fail with `400 VALIDATION_FAILED`.

### 3. `POST /api/v1/auth/register-business` request body mismatch
- **Status:** **OPEN**
- **Area:** Auth (`backend/src/modules/auth/schema.ts` vs `openapi.yaml`)
- **Spec (`openapi.yaml` lines 124-137):** `{ businessName, ownerName, email, password }`
- **Actual backend & frontend (`mappers/auth.ts`):** `{ firstName, lastName, workEmail, countryCode, phoneNumber, password, corporateRole, nationalId, legalCompanyName, companyWebsite?, registeredAddress, city, country, tradeLicenseNumber?, tradeLicenseExpiry?, tradeLicenseFile?, certifyAccuracy: true, agreePolicies: true, digitalSignature }`
- **What breaks if it stays open:** Any client or generated TypeScript type relying on `openapi.yaml` for business registration will fail schema validation (`400 VALIDATION_FAILED`) and new businesses cannot register.

### 4. `POST /api/v1/products` and `PATCH /api/v1/products/{id}` field mismatches
- **Status:** **OPEN**
- **Area:** Products (`backend/src/modules/products/schema.ts` vs `openapi.yaml`)
- **Spec:** Uses `deliveryTimeDays`, requires non-null `categoryId`, omits `imageUrl`, `openingStock`, `openingLocationId`, `isActive`, and lists `active` query enum as `['true', 'false']`.
- **Actual backend & frontend (`mappers/inventory.ts`):** Uses `leadTimeDays`, allows nullable `categoryId`, supports `imageUrl`, `openingStock`, `openingLocationId`, `isActive`, and accepts `active=all`.
- **What breaks if it stays open:** Typed frontend code migrated to `schema.d.ts` will fail TypeScript compilation on `leadTimeDays`, nullable `categoryId`, `imageUrl`, `openingStock`, `isActive`, and `active=all` (or drop opening stock/lead time silently if someone follows the spec).

### 5. `POST /api/v1/users` and `PATCH /api/v1/users/{id}` field mismatches
- **Status:** **OPEN**
- **Area:** Users / Staff (`backend/src/modules/users/schema.ts` vs `openapi.yaml`)
- **Spec:** Requires client-supplied `password` on `POST /users`; omits `roles[]`, `locationId`, `isActive`, and does not document the one-time `{ user, temporaryPassword }` response.
- **Actual backend & frontend (`mappers/settings.ts`):** Generates `temporaryPassword` server-side on `POST /users`, returns `{ user, temporaryPassword }`, and supports `roles[]`, `locationId`, and `isActive`.
- **What breaks if it stays open:** Replacing hand-written DTOs with `schema.d.ts` in Phase 3 breaks staff creation/editing types (cannot type `temporaryPassword`, multi-role `roles[]`, branch assignment `locationId`, or deactivation `isActive`).

### 6. `POST /api/v1/suppliers` & `PATCH /api/v1/suppliers/{id}` alias field
- **Status:** **OPEN**
- **Area:** Suppliers (`backend/src/modules/suppliers/schema.ts` vs `openapi.yaml`)
- **Spec:** Documents only `deliveryTimeDays`.
- **Actual backend & frontend:** Backend accepts and returns both `deliveryTimeDays` and `leadTimeDays`.
- **What breaks if it stays open:** Generated types omit `leadTimeDays`, causing TypeScript errors during Phase 3 migration if callers continue using `leadTimeDays`, or confusion for maintainers over which field is canonical.

### 7. `POST /api/v1/orders` deactivated entity errors & `504 REQUEST_TIMEOUT`
- **Status:** **OPEN** *(spec only; backend and frontend behavior are fixed)*
- **Area:** Orders / Idempotency (`backend/src/modules/orders/service.ts`, `backend/src/shared/errors.ts`)
- **Issue:** `openapi.yaml` did not document `400 VALIDATION_FAILED` for deactivated products/locations (fixed in Phase 1 commit `32e8db5`) or `504 REQUEST_TIMEOUT` on idempotency transaction timeouts (added in commit `05b8f44`).
- **What breaks if it stays open:** Code works at runtime today, but API consumers and generated docs/tests won't know `POST /orders` returns `400` for inactive products/locations or `504 REQUEST_TIMEOUT` on transaction timeouts, risking missing retry/error handling in future clients.

### 8. Frontend inline errors dropped `requestId`
- **Status:** **FIXED** (`6079d08`)
- **Area:** Frontend error handling (`frontend/src/lib/errors.ts`, `frontend/src/components/auth/auth-api.ts`)
- **Issue:** Mutation hooks pass `suppressErrorToast: true` and render inline errors via `getErrorMessage(err)` or `AuthApiError`. Previously neither included `requestId`, so 400, 403, 404, 409, and 429 inline errors did not display the backend `requestId`.
- **Fix:** `getErrorMessage()` and `toAuthApiError()` now preserve and display `Report id: <requestId>` when present, and `ERROR_MESSAGES` covers `REQUEST_TIMEOUT`, `SAME_LOCATION`, `ORDER_NOT_CANCELLABLE`, `PO_NOT_RECEIVABLE`, `RECEIVED_EXCEEDS_ORDERED`, and `PO_NOT_CANCELLABLE`. Verified by `frontend/tests/unit/lib/errors.test.ts`.
- **What would break if reopened:** Users hitting 400/403/404/409/429 on forms would have no `requestId` to share when reporting bugs, making backend log lookup slow or impossible.
