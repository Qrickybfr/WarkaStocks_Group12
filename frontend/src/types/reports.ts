export interface OwnerDashboardBranchRow {
  branchId: string;
  branchName: string;
  salesToday: string;
  salesPeriod: string;
  unitsInStock: number;
  lowStockCount: number;
}

export interface OwnerDashboardData {
  businessName: string;
  policyStatus: string;
  avgVerificationTime: string;
  stockGrowth: string;
  stats: {
    id: string;
    label: string;
    value: string;
    unit?: string;
    subtitle: string;
    tone: "success" | "neutral" | "warning";
    href?: string;
  }[];
  throughput: { day: string; inbound: number; outbound: number }[];
  attentionItems: { id: string; name: string; sku: string; left: number }[];
  categories: { label: string; percent: number }[];
  recentOrders: {
    orderNo: string;
    customer: string;
    status: "PENDING" | "CONFIRMED" | "FULFILLED" | "CANCELLED";
    amount: string;
  }[];
  byBranch: OwnerDashboardBranchRow[];
  purchasing: OwnerDashboardPurchasing | null;
  restockForecast: OwnerDashboardForecast | null;
}

export interface OwnerDashboardPurchasing {
  openCount: number;
  outstandingValue: string;
  overdueCount: number;
  upcoming: {
    id: string;
    poNumber: string;
    supplierName: string;
    branchName: string | null;
    expectedDate: string | null;
    overdue: boolean;
  }[];
}

/** The latest saved restock run. */
export interface OwnerDashboardForecast {
  ranAt: string;
  recommendedCount: number;
  productsEvaluated: number;
}
