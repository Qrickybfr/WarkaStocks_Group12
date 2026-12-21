# M1–M5 Frontend ↔ Backend Contract Check

## Backend bugs found
None. `tests/smoke-m1-m5.test.ts` passed end-to-end against `warka_test` (`1` test file, `1` test passed), confirming M1–M5 registration, approval, suspension/reactivation, deactivation, stock movements/transfers, RBAC `403`, and multi-tenant `404` isolation work as specified.

---

## Session, Base URL, Proxy & Mock Status
- **Session handling**: The frontend does **not** use `credentials: "include"` or the backend's `ws_session` `httpOnly` cookie yet. All client mutations/queries run against `src/lib/temp-store/store-api.ts` and `session-store.ts`, which store session state in a client-readable `warka_session` cookie and `localStorage` (`warka_temp_credentials_v1`, etc.).
- **API base URL & env var**: `src/lib/session.ts` (`getSession()`) is the only place calling a real URL: it reads `process.env.NEXT_PUBLIC_API_URL` and fetches `${apiUrl}/auth/me` server-side with `cookie: cookieStore.toString()`. When `NEXT_PUBLIC_API_URL` is unset, it falls back to parsing the `warka_session` cookie JSON.
- **`/api` proxy**: `next.config.ts` defines **no** `rewrites` for `/api`. Cross-origin requests in development will require either `NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1` with `credentials: "include"` (matching backend `FRONTEND_ORIGIN` CORS) or a Next.js `/api/v1/*` rewrite.
- **Mock data status**: All M1–M5 pages (`/login`, `/register-business`, `/admin/businesses`, `/admin/approvals`, `/settings/users`, `/settings/business`, `/products`, `/stock`, `/stock/transfer`, `/stock/adjust`) still use `temp-store` mock data instead of real `fetch` calls.

---

## Contract Comparison Table (M1–M5)

| Page | Frontend Call / Mock & Types | Backend Response (`api-samples.json`) | Status | Which Side Should Change |
| --- | --- | --- | --- | --- |
| `/login` | `loginTempAuth({ email, password, selectedRole? })` -> `AuthSession { role, userName, locationId, mustChangePassword, business }` (`warka_session` cookie) | `POST /api/v1/auth/login { email, password }` -> `200` `{ user, role, business: { id, name, status }, permissions }` + `ws_session` (`HttpOnly; Path=/; SameSite=Lax`) | **MISMATCH** | **Frontend** (call `/api/v1/auth/login` with `credentials: "include"`, use `ws_session`, read `user.name` & `permissions`) |
| `(auth)` logout | `setTempSessionCookie(null)` clears `warka_session` | `POST /api/v1/auth/logout` -> `200 { ok: true }`, clears `ws_session` | **MISMATCH** | **Frontend** (call `POST /api/v1/auth/logout` with `credentials: "include"`) |
| `getSession()` (`/auth/me`) | `GET ${NEXT_PUBLIC_API_URL}/auth/me` -> parses `role`, `user.name`, `locationId`, `mustChangePassword`, `business` | `GET /api/v1/auth/me` -> `{ user: { id, email, name, role, businessId }, role, business: { id, name, status }, permissions }` | **MISMATCH** | **Frontend** (remove `locationId`/`mustChangePassword` expectations or add `permissions` to `AuthSession`; check `ws_session` cookie existence) |
| `/register-business` | 3-step `BusinessRegistrationData` (`firstName`, `lastName`, `workEmail`, `legalCompanyName`, `phoneNumber`, `nationalId`, `registeredAddress`, etc.) | `POST /api/v1/auth/register-business` expects `{ businessName, ownerName, email, password }` -> `201 { business, user }` | **MISMATCH** | **Frontend** (map `legalCompanyName` → `businessName`, `firstName + lastName` → `ownerName`, `workEmail` → `email`) |
| `/admin/businesses` & `/admin/approvals` | `useAdminBusinesses()` expects `Business[]`; `useUpdateBusinessApproval()` sends `{ id, status }`; `BusinessStatus` has no `REJECTED` | `GET /api/v1/admin/businesses` -> `{ items: [{ id, name, status, createdAt, ownerName, ownerEmail }], page, pageSize, total }`; actions `POST /:id/{approve,reject,suspend,reactivate}` | **MISMATCH** | **Frontend** (unwrap `.items`, add `REJECTED` to `BusinessStatus`, call action endpoints instead of `{ id, status }`) |
| `/settings/users` | `useStaffUsers()` expects `User[]` (`isActive`, `locationId`); `useCreateStaffUser({ name, email, role, locationId })` expects `{ user, temporaryPassword }` | `GET /api/v1/users` -> `{ items: [{ id, name, email, role, active, createdAt }], page, pageSize, total }`; `POST /api/v1/users` requires `password` (≥10 chars), returns `UserDTO`; `PATCH /:id`, `POST /:id/deactivate` | **MISMATCH** | **Frontend** (unwrap `.items`, use `active` instead of `isActive`, send `password` on create, drop `locationId` or keep optional) |
| `/settings/business` & `LocationSelect` | `useLocations()` expects `Location[]` (`isActive`, `phone`); `useUpdateLocation` / `useDeleteLocation` | `GET /api/v1/locations` -> `{ items: [{ id, name, type, address, active, createdAt }], page, pageSize, total }`; `POST /api/v1/locations { name, type, address? }` | **MISMATCH** / **MISSING** | **Frontend** (unwrap `.items`, use `active` instead of `isActive`); **Backend** if `PATCH`/`DELETE /locations/:id` is needed later |
| `/products` & `ProductPicker` | `useProducts()` expects `Product[]` (`leadTimeDays`, `isActive`), `Category[]`, `StockLevel[]`; `createTempProduct` accepts `openingStock`/`openingLocationId` | `GET /api/v1/products` -> `{ items: [{ ..., deliveryTimeDays, active, categoryName, totalQuantity, lowStock, stockByLocation }], page, pageSize, total }`; `POST` initializes `0` stock at all locations | **MISMATCH** | **Frontend** (unwrap `.items`, rename `leadTimeDays` → `deliveryTimeDays` and `isActive` → `active`, read `stockByLocation` directly) |
| `/stock` | `useStock()` expects `StockLevel[]` (`{ productId, locationId, quantity }`) and `StockMovement[]` (`quantity`, `note`, `OPENING_IMPORT`, `PURCHASE_RECEIPT`) | `GET /api/v1/stock` -> `{ items: [{ productId, sku, name, totalQuantity, locations }], ... }`; `GET /api/v1/stock/movements` -> `{ items: [{ ..., type, amount, reason, userName, createdAt }], ... }` | **MISMATCH** | **Frontend** (consume `locations[]` per product, use `amount`/`reason`, align `MovementType` enum to `RECEIPT`, `SALE`, `SALE_CANCEL`, `TRANSFER_OUT`, `TRANSFER_IN`, `ADJUSTMENT`, `DAMAGE`) |
| `/stock/transfer` | `transferTempStock({ productId, fromLocationId, toLocationId, quantity, reason? })` | `POST /api/v1/stock/transfer` (requires/accepts `Idempotency-Key`) -> `{ productId, fromLocationId, toLocationId, quantity, fromQuantity, toQuantity }` | **MATCH** (shape) / **MISMATCH** (Idempotency-Key) | **Frontend** (send `Idempotency-Key` header on transfer) |
| `/stock/adjust` | `adjustTempStock({ productId, locationId, quantity, type: "COUNT" \| "DAMAGE", reason })` | `POST /api/v1/stock/adjust` `{ productId, locationId, mode: "SET_COUNT" \| "DAMAGE" \| "CORRECTION", value, reason }` -> `{ productId, locationId, mode, delta, quantity }` | **MISMATCH** | **Frontend** (send `mode` + `value` + `Idempotency-Key` instead of `type` + `quantity`) |

---

## Cross-Cutting Contract Checks

- **Error format**: Backend returns `{ error: { code, message, details } }` where `details` is `Record<string, string[]>` (object) or `null`. Frontend `src/lib/errors.ts` types `details?: unknown[]` (array) and expects `INVALID_STATE_TRANSITION` instead of backend's `INVALID_STATUS_TRANSITION`.
- **Pagination shape**: All backend list endpoints return `{ items, page, pageSize, total }`; frontend hooks expect plain arrays (`T[]`).
- **Enums**:
  - `Role`: **MATCH** (`SUPER_ADMIN`, `BUSINESS_ADMIN`, `STOREKEEPER`, `SALES_REP`).
  - `BusinessStatus`: **MISMATCH** — frontend omits `REJECTED`.
  - `MovementType`: **MISMATCH** — frontend has `OPENING_IMPORT`, `PURCHASE_RECEIPT` and misses `RECEIPT`, `SALE_CANCEL`.
- **Money & Dates**: **MATCH** — `Decimal(12,2)` returned as strings (e.g. `"11000.00"`), dates returned as ISO 8601 UTC strings.
- **Page Access (`frontend/src/lib/permissions.ts`) vs Backend (`src/shared/permissions.ts`)**:
  - `/stock`: Frontend `ROUTE_RULES` allows `STOREKEEPER` only, while backend `stock:read` allows `BUSINESS_ADMIN`, `STOREKEEPER`, and `SALES_REP`.
  - `/reports`: Frontend allows `STOREKEEPER` and `SALES_REP`, while backend `reports:read` is `BUSINESS_ADMIN` only (`reports:stock` is `BUSINESS_ADMIN` + `STOREKEEPER`, not `SALES_REP`).

---

## Top 5 Most Serious Mismatches
1. **Mock Store vs Real HTTP + Cookie Name (`warka_session` vs `ws_session`)**: All M1–M5 frontend hooks still read/write `localStorage` and `warka_session` instead of calling the Express API with `credentials: "include"` and `ws_session`, and `next.config.ts` has no `/api` proxy rewrite.
2. **Paginated Envelope vs Flat Arrays**: Every backend list endpoint returns `{ items, page, pageSize, total }`, whereas all frontend hooks (`useProducts`, `useLocations`, `useStaffUsers`, `useAdminBusinesses`, `useStock`) expect `T[]`.
3. **Field & Enum Name Drift Across Core DTOs**: `isActive` vs `active`, `leadTimeDays` vs `deliveryTimeDays`, `StockMovement.quantity`/`note` vs `amount`/`reason`, `MovementType` (`PURCHASE_RECEIPT` vs `RECEIPT`), `BusinessStatus` missing `REJECTED`, and `INVALID_STATE_TRANSITION` vs `INVALID_STATUS_TRANSITION`.
4. **Action/Payload Shape Mismatches on Mutations**: `register-business` (`BusinessRegistrationData` vs `{ businessName, ownerName, email, password }`), `POST /users` (frontend omits `password` and expects `temporaryPassword`), `POST /stock/adjust` (`type`/`quantity` vs `mode`/`value`), and `admin/businesses` (`{ id, status }` vs `/approve`, `/reject`, `/suspend`, `/reactivate`).
5. **Role Access Mismatches (`ROUTE_RULES` vs `PERMISSIONS`)**: Frontend blocks `BUSINESS_ADMIN` and `SALES_REP` from `/stock` (backend `stock:read` allows them), and allows `SALES_REP` on `/reports` (backend `reports:read` / `reports:stock` deny `SALES_REP`).

