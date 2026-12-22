/**
 * Pure TypeScript contract for M8 Dashboard endpoints.
 * Zero runtime or external imports — safe to copy directly into the frontend.
 */

export interface StockOnlyDashboardSummary {
  stockUnits: number;
  /** Exact two-decimal ETB string (e.g. "10202.00"). Format for display only. */
  stockValue: string;
  lowStockCount: number;
}

export interface OwnerDashboardStat {
  id: string;
  label: string;
  value: string;
  unit?: string;
  subtitle: string;
  tone: 'success' | 'neutral' | 'warning';
  href?: string;
}

export interface OwnerDashboardBranchRow {
  branchId: string;
  branchName: string;
  salesToday: string;
  salesPeriod: string;
  unitsInStock: number;
  lowStockCount: number;
}

export interface OwnerDashboardSummary extends StockOnlyDashboardSummary {
  businessName: string;
  /** Exact two-decimal ETB string (e.g. "2100.25"). Never sum with parseFloat. */
  totalSales: string;
  completedOrders: number;
  pendingOrders: number;
  totalProducts: number;
  stats: OwnerDashboardStat[];
  throughput: Array<{ day: string; inbound: number; outbound: number }>;
  attentionItems: Array<{ id: string; name: string; sku: string; left: number }>;
  categories: Array<{ label: string; percent: number }>;
  recentOrders: Array<{
    id: string;
    orderNo: string;
    customer: string;
    status: 'CONFIRMED' | 'FULFILLED';
    amount: string;
    createdAt: string;
  }>;
  byBranch: OwnerDashboardBranchRow[];
}

export type DashboardSummary = OwnerDashboardSummary | StockOnlyDashboardSummary;

export interface DashboardQueryParams {
  /** `YYYY-MM-DD` (Addis Ababa UTC+3 day) or ISO 8601 datetime with offset. */
  from?: string;
  /** `YYYY-MM-DD` (exclusive next Addis day) or ISO 8601 datetime with offset. */
  to?: string;
  locationId?: string;
}

/**
 * Type guard distinguishing the full Owner response from the Storekeeper
 * stock-only response (sales/order keys are omitted for Storekeeper).
 */
export function isOwnerSummary(
  summary: DashboardSummary
): summary is OwnerDashboardSummary {
  return 'totalSales' in summary;
}
