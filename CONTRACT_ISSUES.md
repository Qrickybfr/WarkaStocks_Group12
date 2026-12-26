# Contract Issues & Mismatches

Audit comparing `backend/docs/openapi.yaml`, the live Express backend routes/schemas, and the Next.js frontend API client/mappers (branch `fix/integration-hardening`, base `9327f29`).

## Recorded Issues

### 1. Duplicate & double-prefixed paths in `backend/docs/openapi.yaml`
- **Status:** **FIXED** (`openapi.yaml` normalized to 60 canonical paths; `frontend/src/lib/api/schema.d.ts` regenerated via `npm run gen:api`; `tsc --noEmit` passes)
- **Area:** OpenAPI spec (`servers: [{ url: /api/v1 }]`)
- **Contract issue:** 26 path entries repeated `/api/v1/...` even though `servers` already sets `/api/v1`, creating duplicate definitions for `/orders`, `/suppliers`, `/purchase-orders`, `/purchase-orders/{id}`, `/purchase-orders/{id}/issue`, `/purchase-orders/{id}/receive`, `/purchase-orders/{id}/cancel`, `/dashboard/summary`, `/reports/sales`, and `/reports/stock`.
- **Fix:** Merged duplicates and stripped `/api/v1` prefixes from all path keys so every path is relative to `servers: [{ url: /api/v1 }]`.

### 2. `POST /stock/adjust` request body mismatch
- **Status:** **FIXED** (`openapi.yaml` updated; `schema.d.ts` regenerated)
- **Area:** Stock (`backend/src/modules/stock/schema.ts` vs `openapi.yaml`)
- **Previous spec:** `{ productId, locationId, mode: "SET_COUNT" | "DAMAGE" | "CORRECTION", value, reason }`
- **Live backend & frontend:** `{ productId, locationId, type: "COUNT" | "DAMAGE", quantity, reason }`
- **Fix:** Updated `openapi.yaml` to match the backend schema.

### 3. `POST /auth/register-business` request body mismatch
- **Status:** **FIXED** (`openapi.yaml` updated; `schema.d.ts` regenerated)
- **Area:** Auth (`backend/src/modules/auth/schema.ts` vs `openapi.yaml`)
- **Previous spec:** `{ businessName, ownerName, email, password }`
- **Live backend & frontend:** Full registration wizard payload (`firstName`, `lastName`, `workEmail`, `countryCode`, `phoneNumber`, `password`, `corporateRole`, `nationalId`, `legalCompanyName`, `companyWebsite?`, `registeredAddress`, `city`, `country`, `tradeLicenseNumber?`, `tradeLicenseExpiry?`, `tradeLicenseFile?`, `certifyAccuracy: true`, `agreePolicies: true`, `digitalSignature`).
- **Fix:** Updated `openapi.yaml` to match the backend schema.

### 4. `POST /products`, `PATCH /products/{id}`, and `GET /products?active=` mismatches
- **Status:** **FIXED** (`openapi.yaml` updated; `schema.d.ts` regenerated)
- **Area:** Products (`backend/src/modules/products/schema.ts` vs `openapi.yaml`)
- **Previous spec:** Used `deliveryTimeDays`, required non-null `categoryId`, omitted `imageUrl`, `openingStock`, `openingLocationId`, `isActive`, and only allowed `active: ['true', 'false']`.
- **Fix:** Updated `openapi.yaml` to match the backend schema (`leadTimeDays`, nullable `categoryId`, `imageUrl`, `openingStock`, `openingLocationId`, `isActive`, `active: ['true', 'false', 'all']`).

### 5. `POST /users` and `PATCH /users/{id}` mismatches
- **Status:** **FIXED** (`openapi.yaml` updated; `schema.d.ts` regenerated)
- **Area:** Users / Staff (`backend/src/modules/users/schema.ts` vs `openapi.yaml`)
- **Previous spec:** Required client-supplied `password` on `POST /users`; omitted `roles[]`, `locationId`, `isActive`, and the one-time `{ user, temporaryPassword }` response.
- **Fix:** Updated `openapi.yaml` to match the backend schema and response.

### 6. `POST /suppliers` & `PATCH /suppliers/{id}` alias field
- **Status:** **FIXED** (`openapi.yaml` updated; `schema.d.ts` regenerated)
- **Area:** Suppliers (`backend/src/modules/suppliers/schema.ts` vs `openapi.yaml`)
- **Fix:** Added `leadTimeDays` alongside `deliveryTimeDays` to match the backend schema.

### 7. `POST /orders` inactive entity `400` & idempotent `504 REQUEST_TIMEOUT`
- **Status:** **FIXED** (`openapi.yaml` updated; `schema.d.ts` regenerated)
- **Area:** Orders / Idempotency (`backend/src/modules/orders/service.ts`, `backend/src/shared/errors.ts`)
- **Fix:** Documented `400 VALIDATION_FAILED` for inactive product/location on `POST /orders`, `504 REQUEST_TIMEOUT` on `/orders`, `/purchase-orders/{id}/receive`, `/stock/transfer`, and `/stock/adjust`, and added `REQUEST_TIMEOUT` + all current error codes to `ErrorResponse`.

### 8. Frontend inline errors dropped `requestId`
- **Status:** **FIXED** (`6079d08`)
- **Area:** Frontend error handling (`frontend/src/lib/errors.ts`, `frontend/src/components/auth/auth-api.ts`)
- **Fix:** `getErrorMessage()` and `toAuthApiError()` now preserve and display `Report id: <requestId>` when present, and `ERROR_MESSAGES` covers `REQUEST_TIMEOUT`, `SAME_LOCATION`, `ORDER_NOT_CANCELLABLE`, `PO_NOT_RECEIVABLE`, `RECEIVED_EXCEEDS_ORDERED`, and `PO_NOT_CANCELLABLE`. Verified by `frontend/tests/unit/lib/errors.test.ts`.

## Backend Items Flagged for User Decision (No API Changes Made)
1. **`deliveryTimeDays` vs `leadTimeDays` duality:** Suppliers accept/return both fields; Products store `deliveryTimeDays` in DB but accept/return `leadTimeDays` in API. Should we keep both aliases or standardize on one name later?
2. **`SalesOrder.locationId` derived indirectly:** `SalesOrder` has no `locationId` column; the backend infers it from `StockMovement.reason = "Order <orderNumber>"` (returning `null` if missing). Adding a real `locationId` FK column would require a migration; left unchanged for now.
3. **`PENDING` / `REJECTED` business login behavior:** The backend returns `403 BUSINESS_NOT_ACTIVE` instead of issuing a session. Matches the integration plan's open decision; left unchanged pending your decision.
