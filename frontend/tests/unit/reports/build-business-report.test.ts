import { describe, expect, it } from "vitest";
import { toCents } from "@/components/orders/cents";
import { buildBusinessReport } from "@/components/reports/buildBusinessReport";
import type { PurchaseOrder, SalesOrder } from "@/types/commerce";
import type { StockLevel } from "@/types/inventory";
import { makeBranch, makeProduct } from "../../helpers/factories";

describe("buildBusinessReport", () => {
  const now = new Date("2026-12-20T12:00:00.000Z");

  it("returns empty activity and zeroed Main store row when there is no data", () => {
    const main = makeBranch({ id: "loc-main", name: "Main" });
    const report = buildBusinessReport({
      orders: [],
      purchaseOrders: [],
      products: [],
      stockLevels: [],
      locations: [main],
      days: 30,
      branchId: "all",
      now,
    });

    expect(report.hasActivity).toBe(false);
    expect(report.daily).toHaveLength(30);
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].branchName).toBe("Main store");
    expect(report.summary).toEqual({
      totalSales: "0.00",
      orderCount: 0,
      purchasesReceived: "0.00",
      stockValueAtCost: "0.00",
      unitsInStock: 0,
      lowOrOutCount: 0,
    });
  });

  it("computes single-branch cards, daily series in Africa/Addis_Ababa, and avoids float errors", () => {
    const main = makeBranch({ id: "loc-main", name: "Main" });
    const p1 = makeProduct({
      id: "p1",
      costPrice: "10.10",
      price: "19.99",
      reorderPoint: 5,
    });
    const p2 = makeProduct({
      id: "p2",
      costPrice: "5.25",
      price: "9.50",
      reorderPoint: 3,
    });

    // 2026-12-19T21:30:00.000Z is 2026-12-20T00:30:00+03:00 in Africa/Addis_Ababa
    const orders: SalesOrder[] = [
      {
        id: "so-1",
        orderNo: "SO-0001",
        customerId: null,
        locationId: "loc-main",
        status: "COMPLETED",
        total: "19.99",
        createdAt: "2026-12-19T21:30:00.000Z",
        items: [{ productId: "p1", quantity: 1, unitPrice: "19.99", lineTotal: "19.99" }],
      },
      {
        id: "so-2",
        orderNo: "SO-0002",
        customerId: null,
        locationId: "loc-main",
        status: "COMPLETED",
        total: "0.01",
        createdAt: "2026-12-20T09:00:00.000Z",
        items: [{ productId: "p2", quantity: 1, unitPrice: "0.01", lineTotal: "0.01" }],
      },
    ];

    const purchaseOrders: PurchaseOrder[] = [
      {
        id: "po-1",
        poNo: "PO-0001",
        supplierId: "sup-1",
        locationId: "loc-main",
        status: "RECEIVED",
        expectedAt: undefined,
        receivedAt: "2026-12-18T10:00:00.000Z",
        items: [
          {
            productId: "p1",
            name: "Product 1",
            sku: "SKU-1",
            categoryId: null,
            unit: "Piece",
            price: "19.99",
            unitCost: "10.10",
            reorderPoint: 5,
            quantityOrdered: 3,
          },
        ],
      },
      {
        id: "po-2",
        poNo: "PO-0002",
        supplierId: "sup-1",
        locationId: "loc-main",
        status: "PENDING", // ignored for Purchases received
        expectedAt: "2026-12-19T10:00:00.000Z",
        items: [
          {
            productId: "p2",
            name: "Product 2",
            sku: "SKU-2",
            categoryId: null,
            unit: "Piece",
            price: "9.50",
            unitCost: "5.25",
            reorderPoint: 3,
            quantityOrdered: 10,
          },
        ],
      },
    ];

    const stockLevels: StockLevel[] = [
      { productId: "p1", locationId: "loc-main", quantity: 2 },
      { productId: "p2", locationId: "loc-main", quantity: 10 },
    ];

    const report = buildBusinessReport({
      orders,
      purchaseOrders,
      products: [p1, p2],
      stockLevels,
      locations: [main],
      days: 7,
      branchId: "all",
      now,
    });

    expect(report.hasActivity).toBe(true);
    expect(report.daily).toHaveLength(7);
    expect(report.summary.totalSales).toBe("20.00");
    expect(report.summary.orderCount).toBe(2);
    expect(report.summary.purchasesReceived).toBe("30.30");
    expect(report.summary.unitsInStock).toBe(12);
    // 2 * 10.10 + 10 * 5.25 = 20.20 + 52.50 = 72.70
    expect(report.summary.stockValueAtCost).toBe("72.70");
    expect(report.summary.lowOrOutCount).toBe(1);

    const todayPoint = report.daily.find((d) => d.date === "2026-12-20");
    expect(todayPoint?.salesFormatted).toBe("20.00");
    const poDay = report.daily.find((d) => d.date === "2026-12-18");
    expect(poDay?.purchasesFormatted).toBe("30.30");
  });

  it("computes multi-branch rows whose sum equals the Total row and summary cards", () => {
    const bole = makeBranch({ id: "loc-bole", name: "Bole" });
    const piassa = makeBranch({ id: "loc-piassa", name: "Piassa" });
    const p1 = makeProduct({ id: "p1", costPrice: "100.00", reorderPoint: 5 });

    const orders: SalesOrder[] = [
      {
        id: "so-1",
        orderNo: "SO-0001",
        customerId: null,
        locationId: "loc-bole",
        status: "COMPLETED",
        total: "500.00",
        createdAt: "2026-12-20T08:00:00.000Z",
        items: [],
      },
      {
        id: "so-2",
        orderNo: "SO-0002",
        customerId: null,
        locationId: "loc-piassa",
        status: "COMPLETED",
        total: "300.00",
        createdAt: "2026-12-20T09:00:00.000Z",
        items: [],
      },
    ];

    const purchaseOrders: PurchaseOrder[] = [
      {
        id: "po-1",
        poNo: "PO-0001",
        supplierId: "sup-1",
        locationId: "loc-bole",
        status: "RECEIVED",
        expectedAt: undefined,
        receivedAt: "2026-12-19T08:00:00.000Z",
        items: [
          {
            productId: "p1",
            name: "Product 1",
            sku: "SKU-1",
            categoryId: null,
            unit: "Piece",
            price: "150.00",
            unitCost: "100.00",
            reorderPoint: 5,
            quantityOrdered: 4,
          },
        ],
      },
    ];

    const stockLevels: StockLevel[] = [
      { productId: "p1", locationId: "loc-bole", quantity: 10 },
      { productId: "p1", locationId: "loc-piassa", quantity: 2 },
    ];

    const report = buildBusinessReport({
      orders,
      purchaseOrders,
      products: [p1],
      stockLevels,
      locations: [bole, piassa],
      days: 90,
      branchId: "all",
      now,
    });

    expect(report.rows).toHaveLength(2);
    expect(report.rows.map((r) => r.branchName)).toEqual(["Bole", "Piassa"]);
    expect(report.total.branchName).toBe("Total");

    const sumOrders = report.rows.reduce((s, r) => s + r.orders, 0);
    const sumSalesCents = report.rows.reduce((s, r) => s + toCents(r.sales), 0);
    const sumPurchasesCents = report.rows.reduce(
      (s, r) => s + toCents(r.purchasesReceived),
      0,
    );
    const sumUnits = report.rows.reduce((s, r) => s + r.unitsInStock, 0);
    const sumValueCents = report.rows.reduce((s, r) => s + toCents(r.stockValue), 0);
    const sumLow = report.rows.reduce((s, r) => s + r.lowOrOutCount, 0);

    expect(report.total.orders).toBe(sumOrders);
    expect(toCents(report.total.sales)).toBe(sumSalesCents);
    expect(toCents(report.total.purchasesReceived)).toBe(sumPurchasesCents);
    expect(report.total.unitsInStock).toBe(sumUnits);
    expect(toCents(report.total.stockValue)).toBe(sumValueCents);
    expect(report.total.lowOrOutCount).toBe(sumLow);

    expect(report.summary.totalSales).toBe(report.total.sales);
    expect(report.summary.orderCount).toBe(report.total.orders);
    expect(report.summary.purchasesReceived).toBe(report.total.purchasesReceived);
    expect(report.summary.stockValueAtCost).toBe(report.total.stockValue);
    expect(report.summary.unitsInStock).toBe(report.total.unitsInStock);
    expect(report.summary.lowOrOutCount).toBe(report.total.lowOrOutCount);

    // Branch filter narrows to a single branch
    const boleOnly = buildBusinessReport({
      orders,
      purchaseOrders,
      products: [p1],
      stockLevels,
      locations: [bole, piassa],
      days: 90,
      branchId: "loc-bole",
      now,
    });
    expect(boleOnly.rows).toHaveLength(1);
    expect(boleOnly.summary.totalSales).toBe("500.00");
    expect(boleOnly.summary.unitsInStock).toBe(10);
  });
});

