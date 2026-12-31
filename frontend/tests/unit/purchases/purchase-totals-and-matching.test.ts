import { describe, expect, it } from "vitest";
import { normalizeProductName } from "@/components/products/ProductFormFields";
import { computeOrderTotals } from "@/components/purchases/PurchasesView";
import { makeProduct, makePurchaseOrder } from "../../helpers/factories";

describe("computeOrderTotals", () => {
  it("sums ordered units and calculates total amount in cents", () => {
    const po = makePurchaseOrder({
      items: [
        {
          name: "Item A",
          sku: "A-1",
          categoryId: null,
          unit: "Piece",
          price: "200.00",
          unitCost: "120.50",
          reorderPoint: 5,
          quantityOrdered: 4,
        },
        {
          name: "Item B",
          sku: "B-1",
          categoryId: null,
          unit: "Piece",
          price: "50.00",
          unitCost: "33.33",
          reorderPoint: 2,
          quantityOrdered: 3,
        },
      ],
    });

    expect(computeOrderTotals(po)).toEqual({
      orderedUnits: 7,
      receivedUnits: 0,
      amount: "581.99",
    });
  });
});

describe("purchase item matching", () => {
  it("identifies existing vs new products by normalized name", () => {
    const existing = [
      makeProduct({ id: "p-1", name: "Mac Book Pro" }),
      makeProduct({ id: "p-2", name: "Samsung S26 Ultra" }),
    ];
    const existingSet = new Set(
      existing.map((p) => normalizeProductName(p.name)),
    );

    expect(existingSet.has(normalizeProductName("  mac   book pro "))).toBe(true);
    expect(existingSet.has(normalizeProductName("iPhone 17"))).toBe(false);
  });
});

