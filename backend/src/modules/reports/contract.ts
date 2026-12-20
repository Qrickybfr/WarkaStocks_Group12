/**
 * Pure TypeScript contract for M8 Reports & CSV endpoints.
 * Zero runtime or external imports — safe to copy directly into the frontend.
 */

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export type M8ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION_FAILED'
  | 'BUSINESS_NOT_ACTIVE'
  | 'INTERNAL_SERVER_ERROR';

export interface ErrorResponse {
  error: {
    code: M8ErrorCode;
    message: string;
    details: Record<string, string[]> | null;
  };
}

export interface SalesReportRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  /** `null` for walk-in orders (no customer attached). */
  customerName: string | null;
  itemCount: number;
  /** Exact two-decimal ETB string (e.g. "749.50"). */
  total: string;
  /** ISO 8601 UTC timestamp (e.g. "2026-01-10T21:30:00.000Z"). */
  createdAt: string;
}

export interface SalesReportSummary {
  /** Exact two-decimal ETB string across ALL matching rows in the filtered range. */
  totalSales: string;
  orderCount: number;
}

export interface SalesReportResponse {
  items: SalesReportRow[];
  page: number;
  pageSize: number;
  total: number;
  summary: SalesReportSummary;
}

export interface StockReportRow {
  productId: string;
  sku: string;
  name: string;
  locationId: string;
  locationName: string;
  /** Per-location quantity at `locationId`. */
  quantity: number;
  reorderPoint: number;
  /** Product-total-based flag: true when SUM(quantity across all locations) <= reorderPoint. */
  lowStock: boolean;
}

export interface StockReportResponse {
  items: StockReportRow[];
  page: number;
  pageSize: number;
  total: number;
}

export interface StockReportQueryParams {
  /** `YYYY-MM-DD` (Addis Ababa UTC+3 day) or ISO 8601 datetime with offset (validated only). */
  from?: string;
  /** `YYYY-MM-DD` or ISO 8601 datetime with offset (validated only). */
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface SalesReportQueryParams extends StockReportQueryParams {
  /** Optional status filter. Defaults to `REVENUE_STATUSES` (`['COMPLETED']`). */
  status?: OrderStatus;
}
