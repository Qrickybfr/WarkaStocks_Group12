import { fromCents, lineTotal, toCents } from "@/components/orders/cents";
import { toAddisDateKey } from "@/components/stock/buildStockSeries";
import type { PurchaseOrder, SalesOrder } from "@/types/commerce";
import type { Product, StockLevel } from "@/types/inventory";
import type { Location } from "@/types/platform";

export type BusinessReportDays = 7 | 30 | 90;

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

export interface BusinessReportData {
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

const shortDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

const fullDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utcNoon = Date.UTC(y, m - 1, d, 12, 0, 0) + deltaDays * 86_400_000;
  return new Date(utcNoon).toISOString().slice(0, 10);
}

function formatShortLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return shortDateFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function formatFullLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return fullDateFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function getPoAmountCents(po: PurchaseOrder): number {
  let cents = 0;
  for (const item of po.items) {
    cents += toCents(lineTotal(item.unitCost, item.quantityOrdered));
  }
  return cents;
}

export function buildBusinessReport(params: {
  orders: SalesOrder[];
  purchaseOrders: PurchaseOrder[];
  products: Product[];
  stockLevels: StockLevel[];
  locations: Location[];
  days: BusinessReportDays;
  branchId: string; // "all" or specific locationId
  now?: Date;
}): BusinessReportData {
  const {
    orders,
    purchaseOrders,
    products,
    stockLevels,
    locations,
    days,
    branchId,
    now = new Date(),
  } = params;

  const activeLocations = locations
    .filter((l) => l.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name));
  const isMulti = activeLocations.length >= 2;
  const activeProducts = products.filter((p) => p.isActive !== false);
  const productById = new Map(activeProducts.map((p) => [p.id, p]));

  const todayKey = toAddisDateKey(now);
  const startKey = addDaysToKey(todayKey, -(days - 1));

  const targetLocations =
    branchId !== "all"
      ? activeLocations.filter((l) => l.id === branchId)
      : activeLocations;

  const rows: BusinessReportBranchRow[] = targetLocations.map((loc) => {
    const branchOrders = orders.filter((o) => {
      if (o.locationId !== loc.id) return false;
      const d = toAddisDateKey(o.createdAt);
      return d >= startKey && d <= todayKey;
    });
    const salesCents = branchOrders.reduce(
      (sumCents, o) => sumCents + toCents(o.total),
      0,
    );

    const branchPos = purchaseOrders.filter((po) => {
      if (po.status !== "RECEIVED" || po.locationId !== loc.id) return false;
      const dateSource = po.receivedAt ?? po.expectedAt;
      if (!dateSource) return false;
      const d = toAddisDateKey(dateSource);
      return d >= startKey && d <= todayKey;
    });
    const purchasesCents = branchPos.reduce(
      (sumCents, po) => sumCents + getPoAmountCents(po),
      0,
    );

    let unitsInStock = 0;
    let stockValueCents = 0;
    let lowOrOutCount = 0;

    for (const product of activeProducts) {
      const qty =
        stockLevels.find(
          (s) => s.productId === product.id && s.locationId === loc.id,
        )?.quantity ?? 0;
      unitsInStock += qty;
      stockValueCents += toCents(product.costPrice) * Math.max(0, qty);
      if (qty <= product.reorderPoint) {
        lowOrOutCount += 1;
      }
    }

    return {
      locationId: loc.id,
      branchName: isMulti ? loc.name : "Main store",
      orders: branchOrders.length,
      sales: fromCents(salesCents),
      purchasesReceived: fromCents(purchasesCents),
      unitsInStock,
      stockValue: fromCents(stockValueCents),
      lowOrOutCount,
    };
  });

  const totalOrders = rows.reduce((s, r) => s + r.orders, 0);
  const totalSalesCents = rows.reduce((s, r) => s + toCents(r.sales), 0);
  const totalPurchasesCents = rows.reduce(
    (s, r) => s + toCents(r.purchasesReceived),
    0,
  );
  const totalUnits = rows.reduce((s, r) => s + r.unitsInStock, 0);
  const totalStockValueCents = rows.reduce(
    (s, r) => s + toCents(r.stockValue),
    0,
  );

  // Sum of branch rows for Total row; for lowOrOutCount, sum across rows so Total === sum(rows)
  const totalLowOrOut = rows.reduce((s, r) => s + r.lowOrOutCount, 0);

  const total: BusinessReportBranchRow = {
    locationId: "total",
    branchName: "Total",
    orders: totalOrders,
    sales: fromCents(totalSalesCents),
    purchasesReceived: fromCents(totalPurchasesCents),
    unitsInStock: totalUnits,
    stockValue: fromCents(totalStockValueCents),
    lowOrOutCount: totalLowOrOut,
  };

  const allowedLocationIds = new Set(targetLocations.map((l) => l.id));
  const dailySalesMap = new Map<string, number>();
  const dailyPurchasesMap = new Map<string, number>();

  for (const order of orders) {
    if (!allowedLocationIds.has(order.locationId)) continue;
    const d = toAddisDateKey(order.createdAt);
    if (d < startKey || d > todayKey) continue;
    dailySalesMap.set(d, (dailySalesMap.get(d) ?? 0) + toCents(order.total));
  }

  for (const po of purchaseOrders) {
    if (po.status !== "RECEIVED" || !allowedLocationIds.has(po.locationId)) {
      continue;
    }
    const dateSource = po.receivedAt ?? po.expectedAt;
    if (!dateSource) continue;
    const d = toAddisDateKey(dateSource);
    if (d < startKey || d > todayKey) continue;
    dailyPurchasesMap.set(
      d,
      (dailyPurchasesMap.get(d) ?? 0) + getPoAmountCents(po),
    );
  }

  const daily: BusinessReportDailyPoint[] = [];
  let cursor = startKey;
  while (cursor <= todayKey) {
    const sCents = dailySalesMap.get(cursor) ?? 0;
    const pCents = dailyPurchasesMap.get(cursor) ?? 0;
    daily.push({
      date: cursor,
      label: formatShortLabel(cursor),
      fullDate: formatFullLabel(cursor),
      sales: sCents / 100,
      purchases: pCents / 100,
      salesFormatted: fromCents(sCents),
      purchasesFormatted: fromCents(pCents),
    });
    cursor = addDaysToKey(cursor, 1);
  }

  // Note: productById kept for reference if needed
  void productById;

  const hasActivity =
    totalOrders > 0 || totalPurchasesCents > 0 || totalUnits > 0;

  return {
    summary: {
      totalSales: total.sales,
      orderCount: total.orders,
      purchasesReceived: total.purchasesReceived,
      stockValueAtCost: total.stockValue,
      unitsInStock: total.unitsInStock,
      lowOrOutCount: total.lowOrOutCount,
    },
    daily,
    rows,
    total,
    hasActivity,
  };
}

