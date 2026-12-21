# Frontend-to-Backend Integration Needs Report

**Generated:** 2026-12-21  
**Frontend inspected:** `frontend/` (read-only)  
**Backend inspected:** `WarkaStocks_Group12/backend/`

---

## Executive Summary

The frontend currently has **no live backend integration** beyond partial auth wiring:
- Only `frontend/src/components/auth/auth-api.ts` and `frontend/src/lib/session.ts` contain `fetch()` calls (`/auth/login`, `/auth/logout`, `/auth/me`, `/auth/register-business`), and those only run when `NEXT_PUBLIC_API_URL` is set; otherwise they fall back to `src/lib/temp-store/session-store.ts`.
- Every other module in `frontend/src/lib/hooks/**` calls `src/lib/temp-store/store-api.ts` (2,049 lines), `src/lib/mock-auth-store.ts`, `src/lib/admin-chat-store.ts`, or local component state.
- `frontend/next.config.ts` has no `/api` proxy rewrite configured yet.
- `frontend/src/proxy.ts` checks for a session cookie (looking up `process.env.SESSION_COOKIE_NAME` or any cookie) before allowing non-public routes.

---

## Complete Inventory of Frontend Parts Needing a Backend

### 1. Public & Authentication (`(public)` and `(auth)`)

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| `/login` (`LoginForm.tsx`, `auth-api.ts`) | `fetch` to `POST /auth/login` if `NEXT_PUBLIC_API_URL` is set, else `loginTempAuth` | `POST /api/v1/auth/login` (sets `ws_session` httpOnly cookie, returns user + business + permissions) | **Implemented (M1)** |
| `/register-business` (`BusinessRegistrationWizard.tsx`, `auth-api.ts`) | `fetch` to `POST /auth/register-business` if `NEXT_PUBLIC_API_URL` is set, else `registerTempBusiness` | `POST /api/v1/auth/register-business` (creates `PENDING` business + `BUSINESS_ADMIN` user). *Note: frontend wizard also collects license/TIN/company metadata not yet in backend schema.* | **Implemented (M1)** (basic fields; extended license fields not in backend) |
| `/pending-approval` (`PendingApprovalView.tsx`, `session.ts`) | `fetch` to `GET /auth/me` via `getSession()` | `GET /api/v1/auth/me` (or status check for pending/rejected business) | **Implemented (M1)** (note: pending users cannot log in to get a cookie for `/auth/me`) |
| Logout (`LogoutButton.tsx`, `auth-api.ts`) | `fetch` to `POST /auth/logout` | `POST /api/v1/auth/logout` | **Implemented (M1)** |
| `/forgot-password` (`ForgotPasswordForm.tsx`) | `createOwnerResetRequest()` in `mock-auth-store.ts` | `POST /api/v1/auth/forgot-password` (submit owner password reset request / email flow) | **Missing (not in M1)** |
| `/change-password` (`ChangePasswordForm.tsx`) | `completeForcedPasswordChange()` in `mock-auth-store.ts` | `POST /api/v1/auth/change-password` + `mustChangePassword` flag on user/session | **Missing (not in M1)** |
| `/contact` (`ContactAdminChat.tsx`) | `admin-chat-store.ts` (local mock store) | Public/support message submission endpoint (`POST /api/v1/contact` or chat thread API) | **Missing (beyond M1–M8)** |

---

### 2. Super Admin (`(admin)/admin/*`)

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| `/admin/dashboard` (`SuperAdminDashboard.tsx`, `use-admin.ts`) | `getTempAdminDashboard()` | `GET /api/v1/admin/dashboard` (KPIs: total/active/pending/suspended businesses, registration trend chart, priority applications, recent registrations, password reset requests panel) | **Missing (not in M2)** |
| `/admin/approvals` (`ApprovalQueue.tsx`, `use-admin.ts`) | `listTempApplications()`, `updateTempBusinessApproval()` | `GET /api/v1/admin/businesses?status=PENDING` (with application details) + `POST /api/v1/admin/businesses/:id/approve` & `/reject` | **Implemented (M2)** (core transitions exist; frontend expects extra license/application fields) |
| `/admin/businesses` (`BusinessesManagement.tsx`, `use-admin.ts`) | `listTempBusinesses()`, `updateTempBusinessApproval()` | `GET /api/v1/admin/businesses` + `/approve`, `/reject`, `/suspend`, `/reactivate` | **Implemented (M2)** |
| `/admin/messages` (`AdminMessagesView.tsx`) | `listTempChatThreads()` / `admin-chat-store.ts` | Support chat threads list & reply endpoints (`GET/POST /api/v1/admin/messages`) | **Missing (beyond M1–M8)** |
| Password Reset Requests Panel (`PasswordResetRequestsPanel.tsx`) | `mock-auth-store.ts` | Endpoints for Super Admin to view & approve/issue temp passwords for owner reset requests | **Missing (beyond M1–M8)** |

---

### 3. Business Settings, Users & Locations (`(app)/settings/*`)

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| `/settings/users` (`StaffManagement.tsx`, `use-settings.ts`) | `listTempUsers()`, `createTempStaffUser()`, `updateTempStaffUser()`, `resetTempStaffPassword()` | `GET /api/v1/users`, `POST /api/v1/users`, `PATCH /api/v1/users/:id`, `POST /api/v1/users/:id/deactivate` | **Implemented (M3)** |
| Staff password reset (`StaffResetPasswordModal.tsx`, `use-settings.ts`) | `resetTempStaffPassword()` | `POST /api/v1/users/:id/reset-password` (generates/sets temporary password + `mustChangePassword`) | **Missing (not in M3)** |
| `/settings/business` — Profile (`BusinessProfileSettings.tsx`, `use-settings.ts`) | `getTempBusinessProfile()`, `updateTempBusinessProfile()` | `GET /api/v1/business/profile` (or `/settings/business`) and `PATCH` to update name, phone, email, address, TIN/license | **Missing (not in M3)** |
| `/settings/business` — Locations (`LocationsSection.tsx`, `use-settings.ts`, `use-branches.ts`) | `listTempLocations()`, `createTempLocation()`, `updateTempLocation()`, `deleteTempLocation()` | `GET /api/v1/locations`, `POST /api/v1/locations`, plus `PATCH /api/v1/locations/:id` and `DELETE /api/v1/locations/:id` | **Partial (M3)**: `GET` and `POST` implemented; `PATCH` and `DELETE` missing |
| `/settings/inventory` (`InventorySettings.tsx`, `HolidayCalendarSection.tsx`, `use-settings.ts`) | `getTempStockSettings()`, `updateTempStockSettings()` | `GET/PATCH /api/v1/settings/inventory` (default reorder point, low-stock thresholds, restock settings, holiday calendar CRUD) | **Missing (beyond M1–M8)** |
| `/settings/security` (`SecuritySettings.tsx`, `use-settings.ts`) | `changeTempOwnerPassword()` | `POST /api/v1/auth/change-password` (change current user's password) | **Missing (not in M1/M3)** |
| `/settings/notifications` (`app/(app)/settings/notifications/page.tsx`) | Static/placeholder or local state | Notification preferences `GET/PATCH` (if retained) | **Missing** |

---

### 4. Products & Categories (`(app)/products`)

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| `/products` — List & Filter (`ProductsPage.tsx`, `use-products.ts`) | `listTempProducts()` | `GET /api/v1/products?search=&categoryId=&lowStock=&active=&page=&pageSize=` | **Implemented (M4)** |
| `/products` — Create & Edit (`ProductDrawer.tsx`, `use-products.ts`) | `createTempProduct()`, `updateTempProduct()` | `POST /api/v1/products`, `PATCH /api/v1/products/:id` | **Implemented (M4)** |
| `/products` — Deactivate / Delete (`ProductsPage.tsx`, `use-products.ts`) | `deleteTempProduct()` | `POST /api/v1/products/:id/deactivate` (backend intentionally never hard-deletes) | **Implemented (M4)** (route name difference: frontend calls `deleteTempProduct`, backend exposes `POST /deactivate`) |
| Categories (`ProductsPage.tsx`, `ProductDrawer.tsx`, `use-products.ts`) | `listTempCategories()`, `createTempCategory()` | `GET /api/v1/categories`, `POST /api/v1/categories` | **Implemented (M4)** |

---

### 5. Stock & Movements (`(app)/stock/*`)

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| `/stock` — Levels & Movements (`StockPage.tsx`, `use-stocks.tsx`) | `listTempStockLevels()`, `listTempStockMovements()` | `GET /api/v1/stock`, `GET /api/v1/stock/movements` | **Implemented (M5)** |
| `/stock/transfer` (`TransferPageClient.tsx`, `use-stocks.tsx`) | `transferTempStock()` | `POST /api/v1/stock/transfer` | **Implemented (M5)** |
| `/stock/adjust` (`AdjustmentPageClient.tsx`, `use-stocks.tsx`) | `adjustTempStock()` | `POST /api/v1/stock/adjust` | **Implemented (M5)** |

---

### 6. Customers & Sales Orders (`(app)/customers/*`, `(app)/orders/*`) — **M6**

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| `/customers` (`CustomersContainer.tsx`, `use-customers.ts`) | `listTempCustomers()`, `createTempCustomer()` | `GET /api/v1/customers?q=&page=&pageSize=`, `POST /api/v1/customers` | **Not Implemented (M6 — folder empty)** |
| `/customers/[id]` (`CustomerProfileContainer.tsx`, `use-customers.ts`) | `listTempCustomers()`, `updateTempCustomer()`, `listTempOrders()` | `GET /api/v1/customers/:id`, `PATCH /api/v1/customers/:id`, customer order history | **Not Implemented (M6)** |
| `/orders` (`OrdersContainer.tsx`, `OwnerOrdersView.tsx`, `use-orders.ts`) | `listTempOrders()` | `GET /api/v1/orders?status=&customerId=&from=&to=&page=&pageSize=` | **Not Implemented (M6)** |
| `/orders/new` (`NewSaleContainer.tsx`, `use-orders.ts`) | `confirmTempSale()` | `POST /api/v1/orders` (with `Idempotency-Key`, atomic stock deduction, server-calculated totals) | **Not Implemented (M6)** |
| `/orders/[id]` (`OrderDetailContainer.tsx`, `use-orders.ts`) | `listTempOrders()`, `markTempOrderComplete()` | `GET /api/v1/orders/:id`, `POST /api/v1/orders/:id/complete`, `POST /api/v1/orders/:id/cancel` | **Not Implemented (M6)** |

---

### 7. Suppliers & Purchase Orders (`(app)/purchases/*`) — **M7**

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| Suppliers (`SuppliersPanel.tsx`, `SupplierSelect.tsx`, `use-purchases.ts`) | `listTempSuppliers()`, `createTempSupplier()` | `GET /api/v1/suppliers`, `POST /api/v1/suppliers`, `GET /api/v1/suppliers/:id`, `PATCH /api/v1/suppliers/:id` | **Not Implemented (M7 — folder empty)** |
| `/purchases` (`PurchasesContainer.tsx`, `use-purchases.ts`) | `listTempPurchaseOrders()` | `GET /api/v1/purchase-orders?status=&supplierId=&page=&pageSize=` | **Not Implemented (M7)** |
| `/purchases/new` (`NewPurchaseContainer.tsx`, `use-purchases.ts`) | `createTempPurchaseOrder()` | `POST /api/v1/purchase-orders` | **Not Implemented (M7)** |
| `/purchases/[id]` (`PurchaseDetailContainer.tsx`, `use-purchases.ts`) | `listTempPurchaseOrders()`, `cancelTempPurchaseOrder()`, `receiveTempPurchaseOrder()` | `GET /api/v1/purchase-orders/:id`, `PATCH /api/v1/purchase-orders/:id`, `POST /:id/issue`, `POST /:id/receive`, `POST /:id/cancel` | **Not Implemented (M7)** |

---

### 8. Dashboard & Reports (`(app)/dashboard`, `(app)/reports`) — **M8**

| Frontend Page / Component | Current Backing | Backend Endpoints / Capabilities Needed | Backend Status |
|---|---|---|---|
| `/dashboard` (`ExecutiveDashboardContainer.tsx`, `use-dashboard.ts`) | `getTempOwnerDashboard(locationId)` | `GET /api/v1/dashboard?locationId=` (KPI stat cards, weekly throughput chart, attention needed / low stock alerts, recent orders) | **Not Implemented (M8 — folder empty)** |
| `/reports` (`ReportsContainer.tsx`, `use-reports.ts`) | `getTempSalesReport()`, `getTempStockReport()` | `GET /api/v1/reports/sales` (JSON + CSV export), `GET /api/v1/reports/stock` (JSON + CSV export) | **Not Implemented (M8 — folder empty)** |

---

### 9. AI / Future / Offline Pages (`(app)/ai/*`, `/offline`, `/forbidden`)

| Frontend Page / Component | Current Backing | Backend Needs & Notes | Backend Status |
|---|---|---|---|
| `/ai/import` & `/ai/import/[jobId]` (`PhotoImportClient.tsx`, `ReviewImportClient.tsx`) | `sessionStorage` + manual entry (`"AI photo extraction is not connected yet"`) | Stock bulk-import / adjustment commit endpoint if manual batch import is kept; AI extraction is explicitly excluded per backend rules ("Do not build any AI features") | **No AI backend** (can use `POST /api/v1/stock/adjust` for manual rows) |
| `/ai/restock` (`RestockPage.tsx`) | `useProducts()` + empty `SUPPLIERS` / `FORECAST_DATA` placeholders | Restock recommendations / supplier PO creation (`M7` suppliers + purchase orders) | **Not Implemented** (AI forecasting excluded per backend rules) |
| `/offline` & `OfflineTransactionGuard.tsx` | `useOnlineStatus()` + service worker (`public/sw.js`) | Client-side only (no dedicated backend endpoint needed beyond `Idempotency-Key` support on retries) | **N/A (client-side)** |

---

## Summary of Priority Backend Work Needed for Full Frontend Integration

1. **Build Missing Core Modules (M6–M8)**:
   - **M6**: `customers` and `orders`
   - **M7**: `suppliers` and `purchases`
   - **M8**: `dashboard` and `reports`
2. **Add Missing Endpoints in Existing Modules / Auth**:
   - `PATCH /api/v1/locations/:id` and `DELETE /api/v1/locations/:id` (M3)
   - `GET /api/v1/admin/dashboard` (M2)
   - `GET/PATCH /api/v1/business/profile` (or `/settings/business`)
   - `POST /api/v1/auth/change-password` and `POST /api/v1/auth/forgot-password` (plus `mustChangePassword` + `POST /api/v1/users/:id/reset-password` if required)
3. **Frontend Integration Wiring (when ready)**:
   - Replace `src/lib/temp-store/store-api.ts` calls in `src/lib/hooks/**` with `fetch(..., { credentials: 'include' })` against `NEXT_PUBLIC_API_URL` (or a Next.js `/api` rewrite in `next.config.ts`).
   - Align `SESSION_COOKIE_NAME` in `frontend/src/proxy.ts` with the backend's `ws_session` cookie.

