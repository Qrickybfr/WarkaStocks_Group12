import type { BusinessReportData } from "@/components/reports/buildBusinessReport";
import type { SalesReportData } from "@/components/reports/SalesReport";
import type { StockReportData } from "@/components/reports/StockReport";
import type { OwnerDashboardData } from "@/lib/temp-store/store-api";

export function mapDashboardSummaryDto(
  dto: Partial<OwnerDashboardData>,
): OwnerDashboardData {
  return {
    businessName: dto.businessName ?? "Your Business",
    policyStatus: dto.policyStatus ?? "",
    avgVerificationTime: dto.avgVerificationTime ?? "",
    stockGrowth: dto.stockGrowth ?? "",
    stats: Array.isArray(dto.stats) ? dto.stats : [],
    throughput: Array.isArray(dto.throughput) ? dto.throughput : [],
    attentionItems: Array.isArray(dto.attentionItems)
      ? dto.attentionItems
      : [],
    categories: Array.isArray(dto.categories) ? dto.categories : [],
    recentOrders: Array.isArray(dto.recentOrders) ? dto.recentOrders : [],
    byBranch: Array.isArray(dto.byBranch) ? dto.byBranch : [],
  };
}

export function mapSalesReportDto(
  dto: Partial<SalesReportData>,
): SalesReportData {
  return {
    summary: {
      totalSales: String(dto.summary?.totalSales ?? "0.00"),
      orderCount: Number(dto.summary?.orderCount ?? 0),
      averageOrder: String(dto.summary?.averageOrder ?? "0.00"),
      unitsSold: Number(dto.summary?.unitsSold ?? 0),
    },
    daily: Array.isArray(dto.daily) ? dto.daily : [],
    topProducts: Array.isArray(dto.topProducts) ? dto.topProducts : [],
    orders: Array.isArray(dto.orders) ? dto.orders : [],
  };
}

export function mapStockReportDto(
  dto: Partial<StockReportData>,
): StockReportData {
  return {
    summary: {
      productCount: Number(dto.summary?.productCount ?? 0),
      totalUnits: Number(dto.summary?.totalUnits ?? 0),
      lowStockCount: Number(dto.summary?.lowStockCount ?? 0),
      outOfStockCount: Number(dto.summary?.outOfStockCount ?? 0),
      stockValueAtCost: String(dto.summary?.stockValueAtCost ?? "0.00"),
    },
    byLocation: Array.isArray(dto.byLocation) ? dto.byLocation : [],
    rows: Array.isArray(dto.rows) ? dto.rows : [],
  };
}

export function mapBusinessReportDto(
  dto: Partial<BusinessReportData>,
): BusinessReportData {
  return {
    summary: {
      totalSales: String(dto.summary?.totalSales ?? "0.00"),
      orderCount: Number(dto.summary?.orderCount ?? 0),
      purchasesReceived: String(dto.summary?.purchasesReceived ?? "0.00"),
      stockValueAtCost: String(dto.summary?.stockValueAtCost ?? "0.00"),
      unitsInStock: Number(dto.summary?.unitsInStock ?? 0),
      lowOrOutCount: Number(dto.summary?.lowOrOutCount ?? 0),
    },
    daily: Array.isArray(dto.daily) ? dto.daily : [],
    rows: Array.isArray(dto.rows) ? dto.rows : [],
    total: dto.total ?? {
      locationId: "total",
      branchName: "Total",
      orders: 0,
      sales: "0.00",
      purchasesReceived: "0.00",
      unitsInStock: 0,
      stockValue: "0.00",
      lowOrOutCount: 0,
    },
    hasActivity: Boolean(dto.hasActivity),
  };
}
