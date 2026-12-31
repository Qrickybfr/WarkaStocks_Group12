export interface DashboardStat {
  id: string;
  label: string;
  value: string;
  unit?: string;
  subtitle: string;
  tone: "success" | "neutral" | "warning";
  href?: string;
}

export interface ThroughputPoint {
  day: string;
  inbound: number;
  outbound: number;
}

export interface AttentionItem {
  id: string;
  name: string;
  sku: string;
  left: number;
}

export interface CategoryMixItem {
  label: string;
  percent: number;
}

export interface RecentOrderRow {
  orderNo: string;
  customer: string;
  status: "PENDING" | "CONFIRMED" | "FULFILLED" | "CANCELLED";
  amount: string;
}
