import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { NewPurchaseContainer } from "@/components/purchases/NewPurchaseContainer";
import { PurchasesContainer } from "@/components/purchases/PurchasesContainer";
import { listTempProducts, listTempPurchaseOrders, listTempStockLevels } from "@/lib/temp-store/store-api";
import { mockRouter } from "../../setup";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Purchases integration flow", () => {
  it("creates a PENDING order without creating products, then Received adds product and stock", async () => {
    await seedActiveBusiness();
    const user = userEvent.setup();

    const { unmount } = renderWithProviders(<NewPurchaseContainer />);

    await user.type(
      await screen.findByLabelText(/supplier \*/i),
      "Ethio Tech Supply",
    );
    await user.type(screen.getByLabelText(/^sku \*/i), "SKU-PO-1");
    await user.type(screen.getByLabelText(/product name \*/i), "Router Pro");
    await user.type(screen.getByLabelText(/unit \*/i), "Piece");
    await user.type(screen.getByLabelText(/selling price \*/i), "3000");
    await user.type(screen.getByLabelText(/unit cost \*/i), "2000");
    const qtyInput = screen.getByLabelText(/quantity ordered \*/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, "15");

    await user.click(screen.getByRole("button", { name: /save order/i }));

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/purchases"),
    );

    // Product is NOT created while PENDING
    expect(await listTempProducts()).toHaveLength(0);
    const pos = await listTempPurchaseOrders();
    expect(pos[0].status).toBe("PENDING");
    unmount();

    // Render list -> check exact columns and click Received -> Confirm received
    renderWithProviders(<PurchasesContainer />);
    expect(await screen.findByText("PO-0001")).toBeInTheDocument();
    expect(screen.getByText("Ethio Tech Supply")).toBeInTheDocument();
    expect(screen.getByText("ETB 30,000.00")).toBeInTheDocument();

    const headers = screen
      .getAllByRole("columnheader")
      .map((h) => h.textContent?.trim());
    expect(headers).toEqual([
      "PO #",
      "Supplier",
      "Expected",
      "Ordered",
      "Amount",
      "Status",
      "Actions",
    ]);

    await user.click(screen.getByRole("button", { name: /^received$/i }));
    expect(
      await screen.findByText(/mark this order as received\? 1 product will be added/i),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /confirm received/i }),
    );

    await waitFor(async () => {
      const products = await listTempProducts();
      expect(products).toHaveLength(1);
      expect(products[0].name).toBe("Router Pro");
      const levels = await listTempStockLevels();
      expect(levels[0]?.quantity).toBe(15);
    });
  });

  it("cancels a PENDING order and removes action buttons permanently", async () => {
    await seedActiveBusiness();
    const { createTempPurchaseOrder, createTempSupplier } = await import(
      "@/lib/temp-store/store-api"
    );
    const sup = await createTempSupplier({ name: "S1", leadTimeDays: 3 });
    await createTempPurchaseOrder({
      supplierName: sup.name,
      supplierId: sup.id,
      locationId: "loc-main",
      expectedAt: null,
      items: [
        {
          name: "Cancel Item",
          sku: "SKU-C",
          categoryId: null,
          unit: "Piece",
          price: "100.00",
          unitCost: "50.00",
          reorderPoint: 1,
          quantityOrdered: 5,
        },
      ],
    });

    const user = userEvent.setup();
    renderWithProviders(<PurchasesContainer />);

    await user.click(await screen.findByRole("button", { name: /^cancel$/i }));
    expect(
      await screen.findByText(/cancel this order\? this cannot be undone\./i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /cancel order/i }));

    await waitFor(() =>
      expect(screen.getAllByText("Cancelled").length).toBeGreaterThan(0),
    );
    expect(
      screen.queryByRole("button", { name: /^received$/i }),
    ).not.toBeInTheDocument();
    expect(await listTempProducts()).toHaveLength(0);
  });
});

