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
  | 'NOT_FOUND'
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

export interface SalesReportDailyRow {
  date: string;
  total: string;
  orders: number;
}

export interface SalesReportTopProduct {
  productId: string;
  name: string;
  sku: string;
  units: number;
  revenue: string;
}

export interface SalesReportOrderRow {
  orderId: string;
  orderNo: string;
  customerName: string;
  customerPhone: string | null;
  branchName: string | null;
  /** Staff member who made the sale. */
  soldBy: string;
  date: string;
  units: number;
  total: string;
}

export interface SalesReportSummary {
  /** Exact two-decimal ETB string across ALL matching rows in the filtered range. */
  totalSales: string;
  orderCount: number;
  averageOrder: string;
  unitsSold: number;
}

export interface SalesReportResponse {
  summary: SalesReportSummary;
  daily: SalesReportDailyRow[];
  topProducts: SalesReportTopProduct[];
  orders: SalesReportOrderRow[];
  byBranch: SalesReportBranchRow[];
}

export interface SalesReportBranchRow {
  locationId: string | null;
  branchName: string;
  orders: number;
  total: string;
}

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'ISSUED'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED';

export interface PurchaseReportRow {
  purchaseOrderId: string;
  poNumber: string;
  status: PurchaseOrderStatus;
  supplierName: string;
  branchName: string | null;
  orderedAt: string;
  expectedDate: string | null;
  receivedAt: string | null;
  /** Past its expected date and not fully received. */
  overdue: boolean;
  unitsOrdered: number;
  unitsReceived: number;
  orderedValue: string;
  receivedValue: string;
}

export interface PurchaseReportGroupRow {
  id: string | null;
  name: string;
  orders: number;
  orderedValue: string;
  receivedValue: string;
}

export interface PurchaseReportResponse {
  summary: {
    orderCount: number;
    orderedValue: string;
    receivedValue: string;
    outstandingValue: string;
    overdueCount: number;
  };
  bySupplier: PurchaseReportGroupRow[];
  byBranch: PurchaseReportGroupRow[];
  /** Newest 100 orders; the CSV has all of them. */
  orders: PurchaseReportRow[];
}

export interface StockReportLocationRow {
  locationId: string;
  locationName: string;
  units: number;
}

export interface StockReportRow {
  productId: string;
  name: string;
  sku: string;
  locationName: string;
  quantity: number;
  reorderPoint: number;
  costPrice: string;
}

export interface StockReportSummary {
  productCount: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockValueAtCost: string;
}

export interface StockReportResponse {
  summary: StockReportSummary;
  byLocation: StockReportLocationRow[];
  rows: StockReportRow[];
}

export interface BusinessReportDailyPoint {
  date: string;
  label: string;
  fullDate: string;
  sales: number;
  purchases: number;
  salesFormatted: string;
  purchasesFormatted: string;
}

export interface BusinessReportBranchRow {
  locationId: string;
  branchName: string;
  orders: number;
  sales: string;
  purchasesReceived: string;
  unitsInStock: number;
  stockValue: string;
  lowOrOutCount: number;
}

export interface BusinessReportResponse {
  summary: {
    totalSales: string;
    orderCount: number;
    purchasesReceived: string;
    stockValueAtCost: string;
    unitsInStock: number;
    lowOrOutCount: number;
  };
  daily: BusinessReportDailyPoint[];
  rows: BusinessReportBranchRow[];
  total: BusinessReportBranchRow;
  hasActivity: boolean;
}

export interface StockReportQueryParams {
  from?: string;
  to?: string;
  locationId?: string;
}

export interface SalesReportQueryParams extends StockReportQueryParams {
  status?: OrderStatus;
}

export interface PurchaseReportQueryParams extends StockReportQueryParams {
  status?: PurchaseOrderStatus;
  supplierId?: string;
}

export interface BusinessReportQueryParams {
  days?: 7 | 30 | 90;
  locationId?: string;
}
