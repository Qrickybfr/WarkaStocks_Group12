# M8 Frontend Integration Guide (Dashboard, Reports, CSV Export)

For Ezbel and Lensa. Copy the pure TypeScript contract files directly into the frontend (zero backend imports):
- `backend/src/modules/dashboard/contract.ts`
- `backend/src/modules/reports/contract.ts`

---

## 1. Page-to-Endpoint Map & Permissions

Read `permissions` from `GET /api/v1/auth/me` to decide which navigation items and tabs to render.

| Page / UI | Endpoint | Permission string | Roles allowed |
| --- | --- | --- | --- |
| `/dashboard` | `GET /api/v1/dashboard/summary` | `'reports:stock'` | `BUSINESS_ADMIN` (full), `STOREKEEPER` (stock-only) |
| `/reports` → Sales tab | `GET /api/v1/reports/sales` | `'reports:read'` | `BUSINESS_ADMIN` only |
| `/reports` → Sales Export CSV | `GET /api/v1/reports/sales.csv` | `'reports:read'` | `BUSINESS_ADMIN` only |
| `/reports` → Stock tab | `GET /api/v1/reports/stock` | `'reports:stock'` | `BUSINESS_ADMIN`, `STOREKEEPER` |
| `/reports` → Stock Export CSV | `GET /api/v1/reports/stock.csv` | `'reports:stock'` | `BUSINESS_ADMIN`, `STOREKEEPER` |

- **Owner (`BUSINESS_ADMIN`):** sees all dashboard cards, both report tabs, and both CSV buttons.
- **Storekeeper (`STOREKEEPER`):** receives only `{ stockUnits, stockValue, lowStockCount }` from `/dashboard/summary` (sales keys are absent — always narrow with `isOwnerSummary(data)`). Gets `200` on Stock tab / `stock.csv` and `403 FORBIDDEN` on Sales tab / `sales.csv`.
- **Sales Rep (`SALES_REP`) and `SUPER_ADMIN`:** receive `403 FORBIDDEN` on every M8 endpoint. Hide the menu items, and still handle `403` gracefully if navigated to directly.
- All M8 responses send `Cache-Control: no-store`.

---

## 2. Typed Fetch Helper & Error Mapping

```ts
import type { ErrorResponse, M8ErrorCode } from './reports/contract';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    public readonly code: M8ErrorCode,
    public readonly status: number,
    message: string,
    public readonly details: Record<string, string[]> | null = null
  ) {
    super(message);
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ErrorResponse | null;
    if (body?.error) {
      throw new ApiError(body.error.code, res.status, body.error.message, body.error.details);
    }
    throw new ApiError('INTERNAL_SERVER_ERROR', res.status, 'Unexpected error');
  }
  return res.json() as Promise<T>;
}
```

### Suggested `errors.ts` mapping & UI action

| Code | User message | UI action |
| --- | --- | --- |
| `UNAUTHENTICATED` | "Your session has expired. Please sign in again." | Redirect to `/login` |
| `FORBIDDEN` | "You don't have permission to view this page." | Show access-denied panel |
| `VALIDATION_FAILED` | "Please check the selected date range or page." | Highlight fields from `error.details` |
| `BUSINESS_NOT_ACTIVE` | "Your business account is pending or suspended." | Show account status screen |
| `INTERNAL_SERVER_ERROR` | "Something went wrong. Please try again." | Show retry button |

---

## 3. Date & Money Rules

- **Date-only `from` / `to` (`YYYY-MM-DD`)**: interpreted as **Addis Ababa (`UTC+3`) days**. `from` starts at `00:00:00+03:00`; `to` is an exclusive upper bound (`< next day 00:00:00+03:00`), so last-second orders are never dropped. Full ISO 8601 datetimes with offset also work.
- **No `from`/`to`**: dashboard returns **all-time** order figures; stock figures are **always the current snapshot** (and exclude inactive products when `ACTIVE_PRODUCTS_ONLY = true`).
- **ISO UTC display**: format `createdAt` using `Africa/Addis_Ababa`:
  ```ts
  const fmtDate = new Intl.DateTimeFormat('en-ET', {
    timeZone: 'Africa/Addis_Ababa',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  fmtDate.format(new Date(row.createdAt));
  ```
- **Money strings (ETB)**: always exact two-decimal strings (`"1800.00"`). **Never** use `parseFloat` to sum them — display as `${row.total} ETB` (or use `Intl.NumberFormat` only for display formatting).
- **`lowStock` flag**: computed per product **total** across all locations (`SUM(quantity) <= reorderPoint`). Each stock report row keeps its per-location `quantity`.
- **Sales `status` default**: omitting `status` filters to `REVENUE_STATUSES` (`['COMPLETED']`).

---

## 4. Pagination & React/Next Example

List responses return `{ items, page, pageSize, total }` (sales also includes `summary: { totalSales, orderCount }` covering **all** matching rows in the filtered range). Defaults: `page=1`, `pageSize=20`, max `pageSize=100`.

```tsx
const [data, setData] = useState<SalesReportResponse | null>(null);
const [loading, setLoading] = useState(true);
const [error, setError] = useState<ApiError | null>(null);

useEffect(() => {
  setLoading(true);
  setError(null);
  const qs = new URLSearchParams({ from, to, page: String(page), pageSize: '20' });
  apiGet<SalesReportResponse>(`/api/v1/reports/sales?${qs}`)
    .then(setData)
    .catch((err) => setError(err instanceof ApiError ? err : new ApiError('INTERNAL_SERVER_ERROR', 500, 'Unexpected error')))
    .finally(() => setLoading(false));
}, [from, to, page]);

if (loading) return <p>Loading sales report...</p>;
if (error) return <p role="alert">{ERROR_MESSAGES[error.code]}</p>;
if (!data || data.items.length === 0) return <p>No sales found for this date range.</p>;
```

---

## 5. CSV Download

Both CSV endpoints stream all matching rows in 1,000-row DB batches, start with a **UTF-8 BOM (`\uFEFF`)** so Excel renders Amharic text properly, and prefix cells beginning with `=`, `+`, `-`, `@`, tab, or CR with `'` to prevent spreadsheet formula injection. **Do not strip the BOM**, and treat a leading `'` as intentional security neutralisation.

- **Option A (same-site anchor / `window.location`):**
  Works when frontend and API share a site (cookie `SameSite=Lax` is sent on top-level GET):
  ```tsx
  <a href={`${API_URL}/api/v1/reports/sales.csv?from=2026-12-01&to=2026-12-20`}>
    Export Sales CSV
  </a>
  ```
- **Option B (`fetch` with `credentials: 'include'` → Blob download):**
  Best when handling JSON errors (`401`/`403`/`500`) in UI before saving. To read the server filename from `Content-Disposition`, the API must add `exposedHeaders: ['Content-Disposition']` to CORS in `src/app.ts` (tracked in `M8_NEEDS_MULUALEM.md`).
  ```ts
  const res = await fetch(`${API_URL}/api/v1/reports/stock.csv`, { credentials: 'include' });
  if (!res.ok) throw new Error((await res.json()).error.message);
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(cd)?.[1] ?? 'stock.csv';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  ```

---

## 6. Real Sample Responses (captured from live scratch DB `warka_stocks_m8check_test`)

### Owner `GET /api/v1/dashboard/summary` (`200`, `Cache-Control: no-store`)
```json
{"totalSales":"1800.00","completedOrders":2,"pendingOrders":2,"totalProducts":4,"stockUnits":34,"stockValue":"33370.00","lowStockCount":3}
```

### Storekeeper `GET /api/v1/dashboard/summary` (`200`, `Cache-Control: no-store`)
```json
{"stockUnits":34,"stockValue":"33370.00","lowStockCount":3}
```

### Owner `GET /api/v1/reports/sales?page=1&pageSize=2` (`200`)
```json
{"items":[{"id":"cmxvu1y8h000vrjijpgqudyr4","orderNumber":"DEMO-3D9AFA-005","status":"COMPLETED","customerName":"ሳራ ታደሰ (ቡና)","itemCount":1,"total":"900.00","createdAt":"2026-12-19T22:00:00.000Z"},{"id":"cmxvu1y7r000nrjij33r9quf1","orderNumber":"DEMO-3D9AFA-001","status":"COMPLETED","customerName":"Abebe Bekele","itemCount":1,"total":"900.00","createdAt":"2026-11-24T21:00:00.000Z"}],"page":1,"pageSize":2,"total":2,"summary":{"totalSales":"1800.00","orderCount":2}}
```

### Owner/Storekeeper `GET /api/v1/reports/stock?page=1&pageSize=2` (`200`)
```json
{"items":[{"productId":"cmxvu1y72000irjijwtzke57r","sku":"3D9AFA-LOW-3","name":"Demo Low Stock (Below)","locationId":"cmxvu1y510005rjijmni9lt0o","locationName":"Mida Main Depot","quantity":2,"reorderPoint":6,"lowStock":true},{"productId":"cmxvu1y6j000drjij0sxntk6w","sku":"3D9AFA-LOW-1","name":"Demo Low Stock (Boundary)","locationId":"cmxvu1y510005rjijmni9lt0o","locationName":"Mida Main Depot","quantity":5,"reorderPoint":5,"lowStock":true}],"page":1,"pageSize":2,"total":5}
```

### `GET /api/v1/reports/sales.csv` (`200`, `filename="sales-2026-12-20.csv"`)
```csv
id,orderNumber,status,customerName,itemCount,total,createdAt
cmxvu1y8h000vrjijpgqudyr4,DEMO-3D9AFA-005,COMPLETED,ሳራ ታደሰ (ቡና),1,900.00,2026-12-19T22:00:00.000Z
cmxvu1y7r000nrjij33r9quf1,DEMO-3D9AFA-001,COMPLETED,Abebe Bekele,1,900.00,2026-11-24T21:00:00.000Z
```

### `GET /api/v1/reports/stock.csv` (`200`, `filename="stock-2026-12-20.csv"`)
```csv
productId,sku,name,locationId,locationName,quantity,reorderPoint,lowStock
cmxvu1y72000irjijwtzke57r,3D9AFA-LOW-3,Demo Low Stock (Below),cmxvu1y510005rjijmni9lt0o,Mida Main Depot,2,6,true
cmxvu1y6j000drjij0sxntk6w,3D9AFA-LOW-1,Demo Low Stock (Boundary),cmxvu1y510005rjijmni9lt0o,Mida Main Depot,5,5,true
cmxvu1y6v000grjij4ouupxnh,3D9AFA-LOW-2,Demo Out of Stock (Zero),cmxvu1y510005rjijmni9lt0o,Mida Main Depot,0,4,true
```

### Errors (`401`, `403`, `400`)
```json
{"error":{"code":"UNAUTHENTICATED","message":"Authentication required","details":null}}
{"error":{"code":"FORBIDDEN","message":"You do not have permission to perform this action","details":null}}
{"error":{"code":"VALIDATION_FAILED","message":"Validation failed","details":{"query.from":["from must be before or equal to to"]}}}
```

---

## 7. Quick `curl` Smoke Test Per Role

```bash
# Owner
curl -c /tmp/owner.c -X POST http://localhost:4000/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"owner@mida.et","password":"Password123!"}'
curl -b /tmp/owner.c 'http://localhost:4000/api/v1/dashboard/summary'

# Storekeeper
curl -c /tmp/store.c -X POST http://localhost:4000/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"store@mida.et","password":"Password123!"}'
curl -b /tmp/store.c 'http://localhost:4000/api/v1/dashboard/summary'
curl -i -b /tmp/store.c 'http://localhost:4000/api/v1/reports/sales'   # 403 FORBIDDEN

# Sales Rep (all 403)
curl -c /tmp/sales.c -X POST http://localhost:4000/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"sales@mida.et","password":"Password123!"}'
curl -i -b /tmp/sales.c 'http://localhost:4000/api/v1/reports/stock'   # 403 FORBIDDEN

# SUPER_ADMIN (all 403)
curl -c /tmp/admin.c -X POST http://localhost:4000/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"superadmin@warka.et","password":"Password123!"}'
curl -i -b /tmp/admin.c 'http://localhost:4000/api/v1/dashboard/summary' # 403 FORBIDDEN
```

---

## 8. Open Team Decisions

1. **Storekeeper dashboard:** Backend currently serves stock-only data on `GET /api/v1/dashboard/summary` to `STOREKEEPER`; confirm whether the frontend keeps `/dashboard` Owner-only or renders the stock-only cards for Storekeeper.
2. **`REVENUE_STATUSES`:** Currently `['COMPLETED']` only (`backend/src/modules/reports/schema.ts`). Confirm whether `CONFIRMED` orders should count toward sales totals.
3. **Active-product stock rule:** Currently `ACTIVE_PRODUCTS_ONLY = true` (`backend/src/modules/reports/schema.ts`), so inactive products and their stock rows are excluded from dashboard, `/reports/stock`, and `stock.csv`. Confirm if inactive stock should ever be shown.
4. **PDF export:** Not built (SRS requires CSV only).
