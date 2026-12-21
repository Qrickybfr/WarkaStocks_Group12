# Warka Stocks: Backend Requirements for M1 to M5

**Date:** 2026-12-21
**Based on:** the uploaded `frontend.zip` (read-only: `src/types`, `src/lib/temp-store/store-api.ts`, `session-store.ts`, `permissions.ts`, `errors.ts`, `validations`, hooks, `proxy.ts`) and the *Warka Stocks backend plan* (PDF, Dec 14).
**Scope:** M1 Sign-in, M2 Business admin, M3 Users and locations, M4 Products, M5 Stock.

How to read this file: every section lists what the frontend sends and expects, what the plan already says, and a **MUST / SHOULD / LATER** priority.

- **MUST** means the frontend cannot connect that area without it.
- **SHOULD** means the area works without it, but a visible feature breaks or stays mocked.
- **LATER** means it is outside M1 to M5, so skip it for now.

---

## 0. Cross-cutting rules (apply to every endpoint)

| # | Rule | Source |
|---|---|---|
| 0.1 | All routes under `/api/v1`, JSON in and out, httpOnly cookie `ws_session`, max 12 h. | Plan |
| 0.2 | Money is a string with two decimals (`"1250.00"`). Dates are ISO 8601 UTC. | Plan; frontend `Product.price: string` |
| 0.3 | Error body: `{ error: { code, message, details? } }`. | Plan; frontend `ApiErrorBody` |
| 0.4 | Every query is filtered by the session's `businessId`. A record from another business returns **404**, never 403 and never its data. | Plan |
| 0.5 | Zod validation on every body and query; failure returns `VALIDATION_FAILED` with field details. | Plan |
| 0.6 | Audit log for sign-ins, role changes, stock changes. | Plan |
| 0.7 | OpenAPI file lists each endpoint with request, response and error codes. | Plan |
| 0.8 | Tests for each endpoint: success, wrong role (403), other business (404). | Plan |
| 0.9 | **CORS** with `credentials: true` for the frontend origin, or the frontend adds a Next.js `/api` rewrite. The frontend has **no rewrite yet**. | Frontend `next.config.ts` |
| 0.10 | The frontend `proxy.ts` accepts *any* cookie unless `SESSION_COOKIE_NAME` is set. Set it to `ws_session` in the frontend `.env`. | Frontend `proxy.ts` |

### 0.A List shape mismatch (decide once)

The plan says every list returns `{ items, page, pageSize, total }`. The frontend hooks currently expect a **plain array** and filter, search and low-stock check **on the client**. They load all products, all stock levels and all movements at once.

**Recommendation:** keep the plan's envelope on the backend. Make `pageSize` default to a large value (for example 100, max 500). The frontend adapter unwraps `items`. Until the frontend adds paging UI, tell the frontend team that they must request enough rows, or that they must page. Agree this on the contract call, not later.

### 0.B Error codes

| Code | In plan | Frontend has a message | Action |
|---|---|---|---|
| `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `BUSINESS_NOT_ACTIVE`, `DUPLICATE_SKU`, `INSUFFICIENT_STOCK`, `IDEMPOTENCY_CONFLICT` | yes | yes | Use as is |
| `DUPLICATE_EMAIL` | no | yes | **Add.** Used by register-business and create staff |
| `SESSION_EXPIRED` | no | yes | **Add.** Returned when the cookie is expired |
| `INVALID_STATE_TRANSITION` | no | yes | **Add.** For approve/suspend/reactivate on the wrong status |
| `RATE_LIMITED` | no | yes | Add for `/auth/login` |
| `SAME_LOCATION`, `ORDER_NOT_CANCELLABLE`, `PO_*`, `RECEIVED_EXCEEDS_ORDERED` | yes | **no** | Backend keeps them. Frontend must add messages, or users see a generic error |

`INSUFFICIENT_STOCK` must carry `details: [{ productId, available, requested }]`. The frontend reads this exact shape (`isInsufficientStock`).

---

## M1. Sign-in

### M1.1 `POST /auth/login`  (MUST)

- **Request (frontend sends):** `{ email, password, rememberDevice }`. The frontend login schema allows a password of 6 or more characters.
- **Behavior:**
  - Verify with argon2id. Generic message for wrong email or password (`UNAUTHENTICATED`).
  - Deactivated user: `FORBIDDEN`.
  - Set the `ws_session` cookie.
  - Block **SUSPENDED** with `BUSINESS_NOT_ACTIVE`.
  - **PENDING (and REJECTED) must still get a cookie.** See M1.5.
  - Rate limit failed attempts.
  - Write a sign-in audit row.
- **Response:** the same shape as `/auth/me` (M1.2).

### M1.2 `GET /auth/me`  (MUST)

The frontend parser (`parseSessionPayload`) reads this shape. Return exactly:

```json
{
  "user": {
    "id": "…", "name": "Abebe Kebede", "email": "…",
    "role": "BUSINESS_ADMIN",
    "locationId": null,
    "mustChangePassword": false
  },
  "business": { "id": "…", "name": "…", "status": "ACTIVE" },
  "permissions": ["products:read", "products:write", "…"]
}
```

- `role` must be one of `SUPER_ADMIN | BUSINESS_ADMIN | STOREKEEPER | SALES_REP`.
- `business` is `null` for the Super Admin.
- `business.status` is `PENDING | ACTIVE | SUSPENDED`. The frontend also accepts `APPROVED` and maps it to `ACTIVE`.
- `locationId` is the user's assigned branch (null for the Owner).
- `userName` comes from `user.name`.
- `permissions` replaces `lib/permissions.ts` (plan decision). Until the frontend switches, the roles must match the frontend table in M1.6.
- Return `401 UNAUTHENTICATED` with no valid cookie. The frontend treats any non-2xx as signed out.

### M1.3 `POST /auth/logout`  (MUST)

Clear the cookie. Always 200.

### M1.4 `POST /auth/register-business`  (MUST)

**The frontend sends a much larger body than the plan's basic fields.** The whole `BusinessRegistrationData` is posted:

| Group | Fields |
|---|---|
| Owner | `firstName, lastName, workEmail, countryCode, phoneNumber, password, corporateRole, nationalId` |
| Business | `legalCompanyName, companyWebsite?, registeredAddress, city, country, tradeLicenseNumber?, tradeLicenseExpiry?, tradeLicenseFile? {name,size,type}` |
| Attestation | `certifyAccuracy, agreePolicies, digitalSignature` |

Backend must:

1. Create the business with status **PENDING**, and the owner with role `BUSINESS_ADMIN`. Store every field above (the approval screen shows them). Use new columns or an `applications` table.
2. **Create a default location named "Main" (type `SHOWROOM`)**, the way the frontend mock does. Without it, an Owner who is approved has no branch to hold stock.
3. Generate an `applicationCode` such as `#APP-2026-0001`.
4. Set `flagged = true` when there is no license number and no license file.
5. Password: at least 10 characters. Hash with argon2id.
6. Duplicate email anywhere in the system: `DUPLICATE_EMAIL`.
7. The frontend mock **signs the new owner in** after registering. Do the same (set the cookie) so `/pending-approval` can call `/auth/me`.
8. `tradeLicenseFile` is metadata only in the frontend. Real file upload is **LATER**.

### M1.5 Pending-approval flow  (MUST, the main gap)

The plan says business status is checked with `BUSINESS_NOT_ACTIVE`, but a pending Owner needs to be signed in to reach `/pending-approval`, which calls `/auth/me`.

- Login and register issue a cookie for a **PENDING** business.
- `/auth/me` returns `business.status = "PENDING"`.
- **Every other business endpoint** (products, stock, users, …) returns `BUSINESS_NOT_ACTIVE` unless the status is ACTIVE.
- SUSPENDED: login is blocked (`BUSINESS_NOT_ACTIVE`).
- **REJECTED:** the frontend `BusinessStatus` type has no REJECTED value and today maps rejected to SUSPENDED. Either the backend returns `SUSPENDED` for rejected businesses in `/auth/me`, or the frontend adds `REJECTED`. Agree with the frontend.

### M1.6 Role handling the plan misses  (MUST decide)

1. **Owner working as staff.** The frontend login page has a role picker (`/select-role`). A `BUSINESS_ADMIN` may sign in as Storekeeper or Sales Rep (`activeRole`). The Owner then sees `/stock`, `/purchases`, `/orders/new`. In real mode the frontend currently **does not send the chosen role** to the backend. Options:
   - (a) Backend accepts an optional `role` on login for Owners and stores `activeRole` in the session. All permission checks use `activeRole`. `/auth/me` returns `role = activeRole`.
   - (b) Drop the feature and give the Owner access to those pages.
   Pick one with the frontend team. Without it, an Owner cannot open `/stock`.
2. **Frontend route table (what each role may open).** The backend `requirePermission` must match it, because the 403 page and menu come from here:

| Area | SUPER_ADMIN | BUSINESS_ADMIN | STOREKEEPER | SALES_REP |
|---|---|---|---|---|
| `/admin/*` | yes | no | no | no |
| `/dashboard`, `/settings/*` | no | yes | no | no |
| `/products` | no | yes | yes | no |
| `/stock`, `/stock/transfer`, `/stock/adjust` | no | no (only as Storekeeper) | yes | no |
| `/purchases`, `/ai/*` | no | no | yes | no |
| `/customers`, `/orders` | no | yes | no | yes |
| `/orders/new` | no | no | no | yes |
| `/reports` | no | no | stock view | sales view |

   Note the difference from the plan: the plan lets **all roles read stock levels** and lets Sales Rep read products (the new-sale page needs a product picker). The frontend page rules are stricter than the API needs to be, which is fine. The API may allow more reads than the pages show, but it must never allow more **writes**.

3. **Branch scoping for staff.** The frontend forces Storekeeper and Sales Rep to act only in their **assigned branch** (`enforceStaffBranch`). The backend must do the same: a staff user's stock writes (transfer from, adjust) in another branch return `FORBIDDEN`. The Owner is not restricted.

### M1.7 `POST /auth/change-password`  (MUST, not in the plan)

Two frontend pages call a password change, with different shapes:

| Caller | Body | Session needed |
|---|---|---|
| `/change-password` (forced change after temp password) | `{ email, currentTempPassword, newPassword }` | No. The user cannot finish login first |
| `/settings/security` (Owner) | `{ currentPassword, newPassword }` | Yes |

Rules:
- New password policy (from the frontend `passwordPolicySchema`): at least 10 characters, with an uppercase letter, a lowercase letter, a number and a symbol.
- Wrong current password: `VALIDATION_FAILED` with a clear message.
- Clear `mustChangePassword` after success.
- Suggested design: `POST /auth/change-password` for the signed-in case, and `POST /auth/change-temp-password` for the public forced-change case. Decide the paths on the contract call.

### M1.8 `mustChangePassword` flag  (MUST)

Add a boolean to the user. Set it to `true` on staff creation and on staff password reset. Return it in login and `/auth/me`. The frontend redirects those users to `/change-password`.

### M1.9 `POST /auth/forgot-password`  (LATER)

The frontend `/forgot-password` page takes `{ email }` and creates an **owner reset request** that the Super Admin approves in a panel (`PasswordResetRequestsPanel`). That needs its own table, Super Admin endpoints and a temporary-password step. It is outside M1 to M8. Skip it, and tell the frontend it stays on the mock.

---

## M2. Business admin (Super Admin only)

### M2.1 `GET /admin/businesses`  (MUST)

The frontend uses **two** views of the same data:

- **Businesses page** needs a `Business[]`: `{ id, name, status, phone?, address?, createdAt }`.
- **Approvals page** needs an **application record** for each business:
  `id, applicationCode, submittedAt, status, flagged, firstName, lastName, workEmail, countryCode, phoneNumber, corporateRole, nationalId, legalCompanyName, companyWebsite, registeredAddress, city, country, tradeLicenseNumber, tradeLicenseExpiry, tradeLicenseFile, digitalSignature`.

Return both in one list (business fields plus an `application` object) or add `GET /admin/applications`. Support `?status=` and paging. Requires the registration fields stored in M1.4.

The Super Admin sees **account status and application data only**, never products, stock or sales.

### M2.2 Status actions  (MUST)

`POST /admin/businesses/:id/approve | reject | suspend | reactivate`

- Transitions: PENDING to approve or reject; ACTIVE to suspend; SUSPENDED to reactivate. Anything else returns `INVALID_STATE_TRANSITION`.
- The frontend's approval queue has extra statuses: `AWAITING_REVIEW, PENDING_MOTI, IN_REVIEW, APPROVED, REJECTED, SUSPENDED`. Store an application status so the queue can show these, or the frontend collapses them. The mock maps APPROVED to business ACTIVE and REJECTED or SUSPENDED to SUSPENDED.
- Write an audit row. Return the updated record.

### M2.3 `GET /admin/dashboard`  (SHOULD, not in the plan)

Used by `/admin/dashboard`:

```json
{ "counts": { "totalBusinesses": 0, "pendingApplications": 0,
              "approvedBusinesses": 0, "suspendedBusinesses": 0 },
  "applications": [ /* recent / priority */ ] }
```

Simple aggregate query. The frontend also draws a registration trend chart, so add `registrationsByDay` or `byMonth`.

### M2 later
`/admin/messages` (support chat) and the password-reset panel: **LATER**.

---

## M3. Users and locations (Owner)

### M3.1 Users

| Endpoint | Priority | Notes |
|---|---|---|
| `GET /users` | MUST | Return `User`: `id, businessId, locationId, name, email, role, isActive, createdAt`. Never return the password hash. |
| `POST /users` | MUST | Body `{ name, email, role, locationId? }`. Role is `STOREKEEPER` or `SALES_REP` only (the Owner cannot create another Owner). **Generate a temporary password on the server and return it once:** `{ user, temporaryPassword }`. Set `mustChangePassword = true`. `DUPLICATE_EMAIL` if the email exists anywhere. If `locationId` is missing or inactive, use the first active location (frontend does the same). |
| `PATCH /users/:id` | MUST | The plan says "role". The frontend edit modal sends any of `{ name, role, isActive, locationId }`. Accept all four. Log role changes in the audit log. The Owner cannot deactivate or demote themselves. |
| `POST /users/:id/deactivate` | MUST | Sets `isActive = false`. A deactivated user cannot sign in. Also covered by `PATCH isActive`. Keep both. |
| `POST /users/:id/reset-password` | SHOULD (not in plan) | Returns `{ temporaryPassword }`, sets `mustChangePassword = true`. Not allowed for the Owner account or an inactive user (`FORBIDDEN`). The temporary password must differ from the previous one. |

### M3.2 Locations

| Endpoint | Priority | Notes |
|---|---|---|
| `GET /locations` | MUST | All roles. Return `{ id, name, type, address?, phone?, isActive }`, sorted by name. Include inactive ones. The frontend filters `isActive !== false`. |
| `POST /locations` | MUST | Body `{ name, type: "SHOWROOM" \| "DEPOT", address?, phone?, isActive? }`. Name unique per business, case-insensitive (`VALIDATION_FAILED`). |
| `PATCH /locations/:id` | MUST (not in plan) | Edit the fields above. Same name check, excluding itself. Deactivation rules below. |
| `DELETE /locations/:id` | SHOULD | The frontend's "delete" is really **deactivate** (`isActive = false`). Implement `DELETE` as a soft deactivate, or have the frontend call `PATCH`. Never hard delete: stock and movements point to locations. |

Deactivation rules (the frontend mock enforces these, so the backend must too, each with a clear message):
1. Cannot deactivate the **last active** location.
2. Cannot deactivate a location that still holds stock above zero ("transfer all stock out first").
3. Cannot deactivate a location with **active staff** assigned ("reassign staff first").

The frontend form also has an `isPrimary` flag. It is not in the `Location` type or the plan. **LATER**, unless the team wants it.

### M3.3 Business profile  (SHOULD, not in the plan)

For `/settings/business`:

- `GET /business/profile` returns `{ name, phone, address, ownerName, ownerEmail }`.
- `PATCH /business/profile` takes `{ name, phone?, address? }`. Name is required. The changed name must show in the next `/auth/me`.

### M3 later
- `/settings/inventory` (`GET/PATCH` stock settings: `defaultReorderPoint`, `defaultUnit`, `lowStockAlertsEnabled`, `restockSettings`, `holidays`): **LATER**. The products page reads `lowStockAlertsEnabled`, so until this exists the frontend keeps its default (`true`).
- `/settings/notifications`: **LATER**.

---

## M4. Products and categories

### M4.1 Product fields

Return and accept exactly the frontend `Product`:

`id, categoryId (nullable), sku, name, unit, price (string), costPrice (string), reorderPoint (int), leadTimeDays (int), isActive, imageUrl?`

### M4.2 Endpoints

| Endpoint | Priority | Notes |
|---|---|---|
| `GET /products` | MUST | Filters: `search` (name or SKU), `categoryId`, `lowStock`, `active`, `page`, `pageSize`. The frontend lists **active** products and also needs inactive ones when "show inactive" is used (it checks `isActive`). Allowed for **Owner, Storekeeper and Sales Rep** (Sales Rep needs it for the sale product picker). |
| `POST /products` | MUST | Owner and Storekeeper. Body = the fields above **plus `openingStock?` and `openingLocationId?`** (see M4.3). |
| `PATCH /products/:id` | MUST | Partial update of the same fields. Not `openingStock`. |
| `POST /products/:id/deactivate` | MUST | Sets `isActive = false`. The frontend method is named `deleteTempProduct`, but it really deactivates. **Never hard delete.** Keep stock and movement history. |
| `GET /categories` | MUST | All roles that can read products. |
| `POST /categories` | MUST | Body `{ name }`. Name required. If a category with the same name (case-insensitive) exists in this business, **return the existing one** instead of an error (the frontend mock does this). |

### M4.3 Rules

1. **SKU unique** per business among **active** products, case-insensitive and trimmed: `DUPLICATE_SKU`. Check on create and on update (excluding itself).
2. **Name unique** per business among active products after normalizing (trim, lowercase, collapse spaces): `VALIDATION_FAILED` "A product with this name already exists."
3. **Opening stock:** if `openingStock` is greater than 0 it must be a whole number of 0 or more. Put it in `openingLocationId` if that location is active, else the first active location. Create a stock level and a `OPENING_IMPORT` movement (note "Opening stock") in the **same transaction** as the product. A staff user may only use their own branch.
4. **Low-stock flag:** the frontend computes `totalStock <= reorderPoint` across all locations (shown only if low-stock alerts are enabled). The `lowStock=true` filter must use the same rule, comparing the **sum of all locations** to `reorderPoint`.
5. Money validated as a non-negative string with two decimals. `reorderPoint` and `leadTimeDays` are non-negative integers.
6. Product writes are logged in the audit log.

---

## M5. Stock

### M5.1 `GET /stock`  (MUST)

Return `StockLevel`: `{ productId, locationId, quantity }`. One row per product and location (rows with 0 are fine; the frontend treats missing as 0). Readable by all roles that need it (Storekeeper, Owner, Sales Rep for the sale page).

### M5.2 `GET /stock/movements`  (MUST)

Return `StockMovement`: `{ id, productId, locationId, type, quantity, note?, createdAt }`.
- `type` is one of `OPENING_IMPORT, PURCHASE_RECEIPT, SALE, TRANSFER_OUT, TRANSFER_IN, ADJUSTMENT, DAMAGE`.
- `quantity` is **signed**: negative removes stock.
- Newest first. Filters `productId`, `locationId`, `type`, `from`, `to`. Not available to Sales Rep (plan).

### M5.3 `POST /stock/transfer`  (MUST)

- Body: `{ productId, fromLocationId, toLocationId, quantity, reason? }`. `quantity` is a positive integer.
- Storekeeper only. Staff may only transfer **out of** their own branch.
- Same from and to: `SAME_LOCATION`.
- In **one transaction**, with a conditional update (`UPDATE … SET quantity = quantity - n WHERE quantity >= n`): remove from the source, add to the destination, and write **two** movements at the same timestamp: `TRANSFER_OUT` (negative) and `TRANSFER_IN` (positive), both with the reason as `note`.
- Not enough stock: `INSUFFICIENT_STOCK` with `details: [{ productId, available, requested }]`.
- Both locations and the product must belong to the business (else 404) and be active.

### M5.4 `POST /stock/adjust`  (MUST)

The frontend sends `{ productId, locationId, quantity, type: "COUNT" | "DAMAGE", reason }`. The meaning of `quantity` depends on `type`:

| type | Meaning of `quantity` | New stock | Movement |
|---|---|---|---|
| `COUNT` | the **counted total** (absolute) | `quantity` | `ADJUSTMENT`, `quantity` = new minus old (signed delta) |
| `DAMAGE` | amount damaged | old minus `abs(quantity)` | `DAMAGE`, negative delta |

- `reason` is required (min length, for audit).
- The result must **never go below zero**: `INSUFFICIENT_STOCK` with details (`available` = current, `requested` = the amount). Use a conditional update inside a transaction.
- Storekeeper only; only in their own branch.
- Write the movement and an audit row.
- This is also the endpoint the AI/manual import page reuses for rows. No new endpoint needed.

### M5.5 Concurrency (plan, tested)

Two simultaneous transfers or adjustments on the same product and location must never both succeed past zero. This is test TAT-08.

---

## Gaps summary (what the plan does not cover but the frontend needs)

| # | Item | Module | Priority |
|---|---|---|---|
| 1 | PENDING business can sign in and read `/auth/me`; other routes return `BUSINESS_NOT_ACTIVE` | M1 | MUST |
| 2 | Owner `activeRole` (work as Storekeeper or Sales Rep) | M1 | MUST decide |
| 3 | Extended registration fields, default "Main" location, application code | M1/M2 | MUST |
| 4 | `mustChangePassword` flag | M1 | MUST |
| 5 | Change password (signed-in and temp-password cases) | M1 | MUST |
| 6 | Staff branch restriction on stock writes | M1/M5 | MUST |
| 7 | `PATCH /locations/:id` and deactivate (with 3 rules) | M3 | MUST |
| 8 | `POST /users/:id/reset-password` and temp password on create | M3 | SHOULD |
| 9 | `PATCH /users/:id` accepts name, role, isActive, locationId | M3 | MUST |
| 10 | `GET/PATCH /business/profile` | M3 | SHOULD |
| 11 | `GET /admin/dashboard` | M2 | SHOULD |
| 12 | Application fields and status in admin list | M2 | MUST |
| 13 | Opening stock on product create | M4 | MUST |
| 14 | Error codes `DUPLICATE_EMAIL`, `SESSION_EXPIRED`, `INVALID_STATE_TRANSITION`, `RATE_LIMITED` | all | MUST |
| 15 | List envelope vs plain arrays; large default `pageSize` | all | MUST decide |
| 16 | `/forgot-password`, admin messages, `/contact`, inventory and notification settings | M1/M2/M3 | LATER |

## Items to settle with the frontend team

1. Paged envelope versus plain arrays (0.A).
2. Owner "work as staff" role picker (M1.6).
3. REJECTED business status, or mapped to SUSPENDED (M1.5).
4. Paths for the two change-password cases (M1.7).
5. Frontend needs: a `/api` rewrite or CORS, `SESSION_COOKIE_NAME=ws_session`, messages for `SAME_LOCATION` and the other new error codes, and sending the selected role on login if (a) is chosen.

## Definition of done per endpoint (from the plan)

In the OpenAPI file; Zod validation returning `VALIDATION_FAILED`; shared role check and business filter; tests for success, 403 and 404; seed data so the frontend developer sees real results; callable on staging.
