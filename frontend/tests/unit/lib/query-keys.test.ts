import { describe, expect, it } from "vitest";
import { queryKeys } from "@/lib/query-keys";

describe("queryKeys", () => {
  it("returns stable top-level keys and parameterized detail keys with ids", () => {
    expect(queryKeys.products).toEqual(["products"]);
    expect(queryKeys.product("p-9")).toEqual(["products", "p-9"]);
    expect(queryKeys.stock).toEqual(["stock"]);
    expect(queryKeys.stockByLocation("loc-2")).toEqual([
      "stock",
      "location",
      "loc-2",
    ]);
    expect(queryKeys.orders).toEqual(["orders"]);
    expect(queryKeys.order("ord-4")).toEqual(["orders", "ord-4"]);
    expect(queryKeys.customerOrders("cust-7")).toEqual([
      "customers",
      "cust-7",
      "orders",
    ]);
    expect(queryKeys.purchase("po-3")).toEqual(["purchases", "po-3"]);
    expect(queryKeys.report("sales", { from: "2026-12-01" })).toEqual([
      "reports",
      "sales",
      { from: "2026-12-01" },
    ]);
  });
});

