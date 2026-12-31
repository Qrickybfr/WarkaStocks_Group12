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
    status: 'PENDING' | 'CONFIRMED' | 'FULFILLED' | 'CANCELLED';
    amount: string;
    createdAt: string;
  }>;
  byBranch: OwnerDashboardBranchRow[];
  purchasing: {
    /** Issued or partly received orders. */
    openCount: number;
    /** Value of goods ordered but not yet received. */
    outstandingValue: string;
    overdueCount: number;
    /** Next five deliveries, soonest first; orders without a date come last. */
    upcoming: Array<{
      id: string;
      poNumber: string;
      supplierName: string;
      branchName: string | null;
      expectedDate: string | null;
      overdue: boolean;
    }>;
  };
  /** Latest saved restock forecast for the whole business, or null before the first run. */
  restockForecast: {
    ranAt: string;
    recommendedCount: number;
    productsEvaluated: number;
  } | null;
}

export type DashboardSummary = OwnerDashboardSummary | StockOnlyDashboardSummary;

export interface NotificationItem {
  id: string;
  type: 'OUT_OF_STOCK' | 'LOW_STOCK' | 'OVERDUE_DELIVERY';
  title: string;
  detail: string;
  href: string;
}

export interface NotificationsResponse {
  /** Most urgent first, at most 20. */
  items: NotificationItem[];
  total: number;
}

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
