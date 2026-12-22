# Warka Stocks Backend API Contract

This document lists the verified fields and behaviors the frontend can rely on for every backend module.
- **Base URL**: `/api/v1`
- **Auth**: `ws_session` `HttpOnly; SameSite=Lax` cookie (`credentials: 'include'`).
- **Money**: Exact two-decimal strings (`"1500.00"`).
- **Dates**: ISO 8601 UTC timestamps (`"2026-12-22T20:00:00.000Z"`), or `YYYY-MM-DD` Addis Ababa (`UTC+3`) day strings where noted.
- **Errors**: `{ error: { code, message, details }, requestId }`.

---

## 1. Auth & Role Switching (`src/modules/auth`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `POST /auth/login` | `{ email, password, rememberDevice?, role? }` | `{ user: { id, email, name, role, roles[], businessId, locationId, mustChangePassword }, role, business, permissions[] }` | Sets `ws_session`. `role` optional (`STOREKEEPER` \| `SALES_REP`), allowed only if in `user.roles` (or Owner). |
| `POST /auth/logout` | — | `{ ok: true }` | Clears `ws_session`. Allowed while `mustChangePassword` is true. |
| `GET /auth/me` | — | `{ user, role, business: { id, name, status } \| null, permissions[] }` | `REJECTED` maps to `"SUSPENDED"` in `business.status`. |
| `POST /auth/register-business` | Full wizard fields (`firstName`, `lastName`, `workEmail`, `countryCode`, `phoneNumber`, `password`, `corporateRole`, `nationalId`, `legalCompanyName`, `registeredAddress`, `city`, `country`, `certifyAccuracy`, `agreePolicies`, `digitalSignature`, optional `companyWebsite`, `tradeLicenseNumber`, `tradeLicenseExpiry`, `tradeLicenseFile`) | `{ business, user, role, permissions[], applicationCode, flagged }` | Creates `PENDING` business, `Main` location, owner user, and `BusinessApplication`. |
| `POST /auth/switch-role` | `{ role: 'BUSINESS_ADMIN' \| 'STOREKEEPER' \| 'SALES_REP' }` | `{ user, role, business, permissions[] }` | Re-issues `ws_session` and writes `SWITCH_ROLE:<from>-><to>` audit log. |
| `POST /auth/change-password` | `{ currentPassword, newPassword }` | `{ ok: true }` | Updates hash, clears `mustChangePassword`, bumps `sessionsValidAfter`, re-issues cookie. |
| `POST /auth/change-temp-password` | `{ email, currentTempPassword, newPassword }` | `{ ok: true }` | Public forced password change. |
| `POST /auth/password-reset-requests` | `{ email }` | `{ message }` (`202`) | Anti-enumeration generic response; rate limited. |

---

## 2. Admin Businesses & Password Resets (`src/modules/admin-businesses`, `SUPER_ADMIN` only)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `GET /admin/dashboard` | — | `{ totalBusinesses, pendingApplications, activeBusinesses, suspendedBusinesses, pendingResetRequests }` | `SUPER_ADMIN` only. |
| `GET /admin/businesses` | `status?`, `page?`, `pageSize?` | `{ items: [{ id, name, status, createdAt, ownerName, ownerEmail, applicationCode, flagged, applicationStatus, submittedAt, corporateRole, city, country, tradeLicenseNumber }], page, pageSize, total }` | Never returns `nationalId`, stock, or sales data. |
| `POST /admin/businesses/:id/{approve,reject,suspend,reactivate}` | `:id` | `{ id, name, status }` | Compare-and-set transition; `409 INVALID_STATE_TRANSITION` on invalid state. |
| `GET /admin/password-reset-requests` | `status?`, `page?`, `pageSize?` | `{ items: [{ id, requestCode, status, requestedAt, userId, userName, userEmail, businessId, businessName }], page, pageSize, total }` | `SUPER_ADMIN` only. |
| `POST /admin/password-reset-requests/:id/approve` | `:id` | `{ id, requestCode, status, temporaryPassword, expiresAt }` | `Cache-Control: no-store`. Temporary password shown once. |
| `POST /admin/password-reset-requests/:id/reject` | `{ note? }` | `{ id, requestCode, status }` | — |

---

## 3. Users, Locations & Business Settings (`src/modules/users`, `locations`, `business`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `GET /users` | `page?`, `pageSize?` | `{ items: [{ id, businessId, locationId, name, email, role, roles[], isActive, mustChangePassword, createdAt }], page, pageSize, total }` | `users:manage` (`BUSINESS_ADMIN`). |
| `POST /users` | `{ name, email, role? \| roles[], locationId? }` | `{ user, temporaryPassword }` | Staff roles: `STOREKEEPER`, `SALES_REP` (supports both together). |
| `PATCH /users/:id` | `{ name?, role?, roles?, isActive?, locationId? }` | `UserDTO` | Removing an active role immediately invalidates existing tokens on next request. |
| `POST /users/:id/deactivate` | `:id` | `UserDTO` | Cannot deactivate self or owner. |
| `POST /users/:id/reset-password` | `:id` | `{ temporaryPassword }` | `Cache-Control: no-store`. |
| `GET /locations` | `page?`, `pageSize?` | `{ items: [{ id, businessId, name, type, address, phone, active, createdAt }], page, pageSize, total }` | `locations:read` (all tenant roles). |
| `POST /locations` | `{ name, type, address?, phone? }` | `LocationDTO` | `locations:write` (`BUSINESS_ADMIN`). |
| `PATCH /locations/:id` / `DELETE /locations/:id` | `{ name?, type?, address?, phone?, isActive? }` | `LocationDTO` | Soft deactivate; `409` if stock > 0, last active branch, or active staff assigned. |
| `GET /business/profile` / `PATCH /business/profile` | `{ name, phone?, address? }` | `{ name, phone, address, ownerName, ownerEmail }` | `users:manage` (`BUSINESS_ADMIN`). |
| `GET /settings/inventory` | — | `{ defaultReorderPoint, defaultUnit, lowStockAlertsEnabled, restockSettings: { lowStockThreshold, defaultReorderQty, defaultUnit, leadTimeBufferDays, notifyLowStock, notifyOutOfStock, autoGenerateDraftPO, notifyChannel }, holidays: [{ id, name, date, operatingStatus, note? }] }` | `BUSINESS_ADMIN` or `STOREKEEPER`. |
| `PATCH /settings/inventory` | Partial `InventorySettingsDTO` | `InventorySettingsDTO` | `settings:manage` (`BUSINESS_ADMIN` only). Max 100 holidays. |

---

## 4. Products & Categories (`src/modules/products`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `GET /categories` / `POST /categories` | `{ name }` | `{ id, name, createdAt }` | `POST` idempotent/unique per business. |
| `GET /products` | `search?`, `categoryId?`, `lowStock?`, `active?`, `page?`, `pageSize?` | `{ items: [{ id, sku, name, categoryId, categoryName, unit, price, costPrice, reorderPoint, leadTimeDays, isActive, totalQuantity, stockByLocation: [{ locationId, locationName, quantity }] }], page, pageSize, total }` | Trigram search on `name`/`sku`. |
| `POST /products` | `{ sku, name, categoryId?, unit, price, costPrice, reorderPoint?, leadTimeDays?, openingStock?, openingLocationId? }` | `ProductDTO` | Initializes zero `StockLevel` at all locations (plus optional `OPENING_IMPORT`). |
| `PATCH /products/:id` / `POST /products/:id/deactivate` | Partial product fields | `ProductDTO` | `products:write` (`BUSINESS_ADMIN`, `STOREKEEPER`). |

---

## 5. Stock (`src/modules/stock`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `GET /stock` | `locationId?`, `productId?`, `search?`, `page?`, `pageSize?` | `{ items: [{ productId, sku, name, reorderPoint, totalQuantity, levels: [{ locationId, locationName, quantity }] }], page, pageSize, total }` | `stock:read` (all tenant roles). |
| `GET /stock/movements` | `productId?`, `locationId?`, `type?`, `from?`, `to?`, `page?`, `pageSize?` | `{ items: [{ id, productId, productName, locationId, locationName, type, amount, reason, userId, createdAt }], page, pageSize, total }` | `stock:movements` (`BUSINESS_ADMIN`, `STOREKEEPER`). |
| `POST /stock/transfer` | `{ productId, fromLocationId, toLocationId, quantity, reason? }` + `Idempotency-Key` | `{ fromLevel, toLevel }` | `stock:adjust` (`STOREKEEPER` active role only). |
| `POST /stock/adjust` | `{ productId, locationId, type: 'COUNT' \| 'DAMAGE', quantity, reason }` + `Idempotency-Key` | `{ level }` | `stock:adjust` (`STOREKEEPER` active role only). |

---

## 6. Customers & Orders (`src/modules/customers`, `src/modules/orders`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `GET /customers` / `POST` / `GET /:id` / `PATCH /:id` | `{ name, phone, email?, address? }` | `{ id, name, phone, email, address, createdAt, updatedAt }` | `customers:read` / `customers:write` (`BUSINESS_ADMIN`, `SALES_REP`). |
| `POST /orders` | `{ locationId, customerId?, items: [{ productId, quantity }] }` + `Idempotency-Key` | `{ id, orderNumber, orderNo, status, locationId, customerId, customer: { id, name, phone } \| null, total, createdAt, updatedAt, items: [{ id, productId, productSku, productName, quantity, unitPrice, lineTotal }] }` | Assigned `SALES_REP` restricted to own `locationId` (`403`); `SALES_REP` with `locationId: null` allowed on any active branch. |
| `GET /orders` / `GET /orders/:id` | `status?`, `customerId?`, `from?`, `to?`, `page?`, `pageSize?` | `OrderDTO` / paginated list | `orders:read` (`BUSINESS_ADMIN`, `SALES_REP`). |
| `POST /orders/:id/complete` / `POST /orders/:id/cancel` | `:id` | `OrderDTO` | `cancel` restores stock (`409 ORDER_NOT_CANCELLABLE` if `COMPLETED`). |

---

## 7. Suppliers & Purchase Orders (`src/modules/suppliers`, `src/modules/purchases`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `GET /suppliers` / `POST` / `GET /:id` / `PATCH /:id` | `{ name, phone, email?, address?, deliveryTimeDays? }` | `{ id, name, phone, email, address, deliveryTimeDays, createdAt, updatedAt }` | `suppliers:manage` (`BUSINESS_ADMIN` only). |
| `POST /purchase-orders` | `{ supplierId, locationId?, expectedDate?, items: [{ productId, quantity, unitCost }] }` | `{ id, poNumber, poNo, supplierId, supplierName, locationId, locationName, status, expectedDate, expectedAt, receivedAt, total, createdAt, updatedAt, items: [{ id, productId, productSku, productName, quantityOrdered, quantityReceived, unitCost, lineTotal }] }` | `po:manage` (`BUSINESS_ADMIN` only). `locationId` defaults to single active location or required for multi-branch. |
| `GET /purchase-orders` / `GET /purchase-orders/:id` | `status?`, `supplierId?`, `locationId?`, `page?`, `pageSize?` | `PurchaseOrderDTO` / paginated list | `po:read` (`BUSINESS_ADMIN`, `STOREKEEPER`). `STOREKEEPER` scoped to own branch (`404` on other branch). |
| `PATCH /purchase-orders/:id` / `POST /:id/issue` / `POST /:id/cancel` | `{ supplierId?, locationId?, expectedDate?, items? }` | `PurchaseOrderDTO` | `po:manage` (`BUSINESS_ADMIN` only). `issue` sets `issuedAt`. |
| `POST /purchase-orders/:id/receive` | `{ locationId?, items: [{ itemId, quantity }] }` + `Idempotency-Key` | `PurchaseOrderDTO` | `po:receive` (`BUSINESS_ADMIN`, `STOREKEEPER`). Uses `po.locationId`; `STOREKEEPER` gets `403` on other branch. |

---

## 8. Dashboard & Reports (`src/modules/dashboard`, `src/modules/reports`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `GET /dashboard/summary` | `from?`, `to?`, `locationId?` | **Owner**: `{ businessName, totalSales, completedOrders, pendingOrders, totalProducts, stockUnits, stockValue, lowStockCount, stats[], throughput[], attentionItems[], categories[], recentOrders[], byBranch: [{ branchId, branchName, salesToday, salesPeriod, unitsInStock, lowStockCount }] }`<br>**Storekeeper**: `{ stockUnits, stockValue, lowStockCount }` | `Cache-Control: no-store`. |
| `GET /reports/sales` | `from?`, `to?`, `locationId?`, `status?` | `{ summary: { totalSales, orderCount, averageOrder, unitsSold }, daily: [{ date, total, orders }], topProducts: [{ productId, name, sku, units, revenue }], orders: [{ orderId, orderNo, customerName, date, units, total }] }` | `reports:read` (`BUSINESS_ADMIN` only). |
| `GET /reports/stock` | `locationId?` | `{ summary: { productCount, totalUnits, lowStockCount, outOfStockCount, stockValueAtCost }, byLocation: [{ locationId, locationName, units }], rows: [{ productId, name, sku, locationName, quantity, reorderPoint, costPrice }] }` | `reports:stock` (`BUSINESS_ADMIN`, `STOREKEEPER`). |
| `GET /reports/business` | `days?: 7 \| 30 \| 90`, `locationId?` | `{ summary: { totalSales, orderCount, purchasesReceived, stockValueAtCost, unitsInStock, lowOrOutCount }, daily: [{ date, label, fullDate, sales, purchases, salesFormatted, purchasesFormatted }], rows: [{ locationId, branchName, orders, sales, purchasesReceived, unitsInStock, stockValue, lowOrOutCount }], total, hasActivity }` | `reports:read` (`BUSINESS_ADMIN` only). `purchases` counts POs `ISSUED` or later by `issuedAt`. |
| `GET /reports/sales.csv` / `GET /reports/stock.csv` | `from?`, `to?`, `status?` | UTF-8 BOM CSV stream | `sales.csv` (`reports:read`), `stock.csv` (`reports:stock`). |

---

## 9. Contact Chat (`src/modules/chat`)

| Endpoint | Request / Params | Response Fields | Notes |
|---|---|---|---|
| `POST /public/chat/threads` | `{ businessName, ownerName, ownerEmail, text }` | `{ threadId, token }` | Public, `Cache-Control: no-store`, 1 MB JSON limit, rate limited (5/hr/IP). |
| `POST /public/chat/threads/:id/messages` | `{ text }` + `X-Chat-Token` | `{ id, sender: 'owner', text, createdAt }` | Max 200 messages/thread, max 1000 chars, wrong token → `404`. |
| `GET /public/chat/threads/:id/messages` | `after?` + `X-Chat-Token` | `{ messages: [{ id, sender: 'owner' \| 'admin', text, createdAt }] }` | Separate poll limit (60/min/thread). |
| `GET /admin/chat/threads` / `GET /:id` / `POST /:id/messages` | `page?`, `pageSize?`, `{ text }` | Paginated threads / detail / `{ id, sender: 'admin', text, createdAt }` | `SUPER_ADMIN` only. `ownerName`/`ownerEmail` are unverified. |

