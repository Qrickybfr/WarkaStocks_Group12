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
  status: "CONFIRMED" | "FULFILLED";
  amount: string;
}

export const EXECUTIVE_SUMMARY = {
  businessName: "Ethio Industrial Supplies & Logistics",
  policyStatus: "Policy: Active & Compliant",
  avgVerificationTime: "1.4 days",
  stockGrowth: "+24%",
} as const;

export const DASHBOARD_STATS: DashboardStat[] = [
  {
    id: "stock-value",
    label: "Stock Value",
    value: "ETB 262.7k",
    subtitle: "+8.4% this month",
    tone: "success",
  },
  {
    id: "active-skus",
    label: "Active SKUs",
    value: "8",
    unit: "items",
    subtitle: "Across 3 locations",
    tone: "neutral",
  },
  {
    id: "low-stock",
    label: "Low Stock",
    value: "5",
    unit: "items",
    subtitle: "Click to view",
    tone: "warning",
    href: "/stock",
  },
  {
    id: "order-revenue",
    label: "Order Revenue",
    value: "ETB 10.4k",
    subtitle: "2 fulfilled orders",
    tone: "success",
  },
];

export const WEEKLY_THROUGHPUT: ThroughputPoint[] = [
  { day: "Mon", inbound: 40, outbound: 32 },
  { day: "Tue", inbound: 64, outbound: 50 },
  { day: "Wed", inbound: 48, outbound: 70 },
  { day: "Thu", inbound: 78, outbound: 54 },
  { day: "Fri", inbound: 94, outbound: 72 },
  { day: "Sat", inbound: 56, outbound: 46 },
  { day: "Sun", inbound: 32, outbound: 26 },
];

export const ATTENTION_ITEMS: AttentionItem[] = [
  {
    id: "1",
    name: "Industrial Storage Rack - 5 Tier",
    sku: "SKU010102",
    left: 12,
  },
  {
    id: "2",
    name: "Stacking Straight Wall Container",
    sku: "SKU010104",
    left: 0,
  },
  {
    id: "3",
    name: "Heavy Duty Pallet Jack Set (Twin Pack)",
    sku: "SKU010107",
    left: 0,
  },
  {
    id: "4",
    name: "Wire Mesh Storage Container",
    sku: "SKU010108",
    left: 31,
  },
  {
    id: "5",
    name: "Conveyor Belt System 3-Meter Module",
    sku: "SKU010109",
    left: 4,
  },
];

export const CATEGORY_MIX: CategoryMixItem[] = [
  { label: "Material Handling & Lifting", percent: 50 },
  { label: "Industrial Containers & Bins", percent: 38 },
  { label: "Storage & Racking Systems", percent: 13 },
];

export const RECENT_ORDERS: RecentOrderRow[] = [
  {
    orderNo: "SO-2026-104",
    customer: "Midroc Construction Logistics",
    status: "CONFIRMED",
    amount: "ETB 6,350.05",
  },
  {
    orderNo: "SO-2026-103",
    customer: "Bole Industrial Park Tenant Assoc.",
    status: "FULFILLED",
    amount: "ETB 4,025",
  },
];
