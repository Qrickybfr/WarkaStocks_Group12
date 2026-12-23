import { describe, expect, it } from "vitest";
import { getStockStatus } from "@/components/stock/StockPage";

describe("getStockStatus", () => {
  it("returns Out when quantity is 0 or negative", () => {
    expect(getStockStatus(0, 5)).toBe("Out");
    expect(getStockStatus(-2, 5)).toBe("Out");
  });

  it("returns Low when quantity is positive and at or below reorderPoint", () => {
    expect(getStockStatus(1, 5)).toBe("Low");
    expect(getStockStatus(5, 5)).toBe("Low");
  });

  it("returns OK when quantity is above reorderPoint", () => {
    expect(getStockStatus(6, 5)).toBe("OK");
    expect(getStockStatus(1, 0)).toBe("OK");
  });
});

