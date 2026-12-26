# Contract Issues & Mismatches

Audit comparing `backend/docs/openapi.yaml`, the live Express backend routes/schemas, and the Next.js frontend API client/mappers (branch `fix/integration-hardening`, base `9327f29`).

## Recorded Issues

### 1. Duplicate & double-prefixed paths in `backend/docs/openapi.yaml`
- **Area:** OpenAPI spec (`servers: [{ url: /api/v1 }]`)
- **Contract issue:** 26 path entries repeat `/api/v1/...` even though `servers` already sets `/api/v1`. This creates duplicate definitions for `/orders`, `/suppliers`, `/purchase-orders`, `/purchase-orders/{id}`, `/purchase-orders/{id}/issue`, `/purchase-orders/{id}/receive`, `/purchase-orders/{id}/cancel`, `/dashboard/summary`, `/reports/sales`, and `/reports/stock`.
- **Actual behavior:** Express mounts every router under `/api/v1/...`; frontend `buildApiUrl()` strips duplicate `/api/v1` prefixes so browser calls hit `/api/v1/<resource>`.
- **Status:** Recorded (spec cleanup deferred from breaking `schema.d.ts` until types are regenerated together in Phase 3).

### 2. `POST /api/v1/stock/adjust` request body mismatch
- **Area:** Stock (`backend/src/modules/stock/schema.ts` vs `openapi.yaml`)
- **Spec (`openapi.yaml` lines 410-416):** `{ productId, locationId, mode: "SET_COUNT" | "DAMAGE" | "CORRECTION", value, reason }`
- **Actual backend & frontend (`use-stocks.tsx`):** `{ productId, locationId, type: "COUNT" | "DAMAGE", quantity, reason }`
- **Status:** Backend and frontend match each other; `openapi.yaml` is outdated.

### 3. `POST /api/v1/auth/register-business` request body mismatch
- **Area:** Auth (`backend/src/modules/auth/schema.ts` vs `openapi.yaml`)
- **Spec (`openapi.yaml` lines 124-137):** `{ businessName, ownerName, email, password }`
- **Actual backend & frontend (`mappers/auth.ts`):** `{ firstName, lastName, workEmail, countryCode, phoneNumber, password, corporateRole, nationalId, legalCompanyName, companyWebsite?, registeredAddress, city, country, tradeLicenseNumber?, tradeLicenseExpiry?, tradeLicenseFile?, certifyAccuracy: true, agreePolicies: true, digitalSignature }`
- **Status:** Backend and frontend match each other; `openapi.yaml` is outdated.

### 4. `POST /api/v1/products` and `PATCH /api/v1/products/{id}` field mismatches
- **Area:** Products (`backend/src/modules/products/schema.ts` vs `openapi.yaml`)
- **Spec:** Uses `deliveryTimeDays`, requires non-null `categoryId`, omits `imageUrl`, `openingStock`, `openingLocationId`, `isActive`, and lists `active` query enum as `['true', 'false']`.
- **Actual backend & frontend (`mappers/inventory.ts`):** Uses `leadTimeDays`, allows nullable `categoryId`, supports `imageUrl`, `openingStock`, `openingLocationId`, `isActive`, and accepts `active=all`.
- **Status:** Backend and frontend match each other; `openapi.yaml` is outdated.

### 5. `POST /api/v1/users` and `PATCH /api/v1/users/{id}` field mismatches
- **Area:** Users / Staff (`backend/src/modules/users/schema.ts` vs `openapi.yaml`)
- **Spec:** Requires client-supplied `password` on `POST /users`; omits `roles[]`, `locationId`, `isActive`, and does not document the one-time `{ user, temporaryPassword }` response.
- **Actual backend & frontend (`mappers/settings.ts`):** Generates `temporaryPassword` server-side on `POST /users`, returns `{ user, temporaryPassword }`, and supports `roles[]`, `locationId`, and `isActive`.
- **Status:** Backend and frontend match each other; `openapi.yaml` is outdated.

### 6. `POST /api/v1/suppliers` & `PATCH /api/v1/suppliers/{id}` alias field
- **Area:** Suppliers (`backend/src/modules/suppliers/schema.ts` vs `openapi.yaml`)
- **Spec:** Documents only `deliveryTimeDays`.
- **Actual backend & frontend:** Backend accepts and returns both `deliveryTimeDays` and `leadTimeDays`.
- **Status:** Works end-to-end; `openapi.yaml` omits `leadTimeDays`.

### 7. `POST /api/v1/orders` deactivated entity errors & `504 REQUEST_TIMEOUT`
- **Area:** Orders / Idempotency (`backend/src/modules/orders/service.ts`, `backend/src/shared/errors.ts`)
- **Issue:** `openapi.yaml` did not document `400 VALIDATION_FAILED` for deactivated products/locations (fixed in Phase 1 commit `32e8db5`) or `504 REQUEST_TIMEOUT` on idempotency transaction timeouts (added in commit `05b8f44`).
- **Status:** Backend implemented and tested; frontend `ERROR_MESSAGES` updated to include `REQUEST_TIMEOUT`, `SAME_LOCATION`, `ORDER_NOT_CANCELLABLE`, `PO_NOT_RECEIVABLE`, `RECEIVED_EXCEEDS_ORDERED`, and `PO_NOT_CANCELLABLE`.

### 8. Frontend inline errors dropped `requestId`
- **Area:** Frontend error handling (`frontend/src/lib/errors.ts`, `frontend/src/components/auth/auth-api.ts`)
- **Issue:** Mutation hooks pass `suppressErrorToast: true` and render inline errors via `getErrorMessage(err)` or `AuthApiError`. Previously neither included `requestId`, so 400, 403, 404, 409, and 429 inline errors did not display the backend `requestId`.
- **Fix:** `getErrorMessage()` and `toAuthApiError()` now preserve and display `Report id: <requestId>` when present, while keeping existing error-code mapping behavior intact. Global toasts in `ApiStatusBannerAndToasts.tsx` already displayed `Report id: <requestId>`.
- **Status:** Fixed and unit-tested.

## Also Noted (Backend Code vs OpenAPI)
- **`openapi.yaml` cleanup** (merging duplicate paths, aligning `/stock/adjust`, `/auth/register-business`, `/products`, `/users`, `/suppliers`, `REQUEST_TIMEOUT`) should be updated and `npm run gen:api` re-run once Phase 3 cleans up mock types.
