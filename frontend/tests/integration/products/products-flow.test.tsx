import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ProductsPage } from "@/components/products/ProductsPage";
import { listTempStockLevels, listTempStockMovements } from "@/lib/temp-store/store-api";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Products integration flow", () => {
  it("adds a product with opening stock, shows it in the list, and removes it via confirmation dialog", async () => {
    await seedActiveBusiness();
    const user = userEvent.setup();

    renderWithProviders(<ProductsPage role="STOREKEEPER" />, {
      withStockProvider: true,
    });

    await user.click(
      await screen.findByRole("button", { name: /add your first product/i }),
    );

    await user.type(screen.getByLabelText(/sku \*/i), "SKU-100");
    await user.type(screen.getByLabelText(/product name \*/i), "Samsung S26 Ultra");
    await user.type(screen.getByLabelText(/unit \*/i), "Piece");
    await user.type(screen.getByLabelText(/selling price \*/i), "140000");
    await user.type(screen.getByLabelText(/cost price \*/i), "120000");
    await user.type(screen.getByLabelText(/opening stock/i), "25");

    await user.click(screen.getByRole("button", { name: /create product/i }));

    expect(await screen.findByText("Samsung S26 Ultra")).toBeInTheDocument();

    const levels = await listTempStockLevels();
    expect(levels[0]?.quantity).toBe(25);
    const movements = await listTempStockMovements();
    expect(movements[0]).toMatchObject({
      type: "OPENING_IMPORT",
      quantity: 25,
    });

    // Click product card -> open detail modal -> click Remove -> confirm dialog
    await user.click(screen.getByRole("button", { name: /samsung s26 ultra/i }));
    await user.click(screen.getByRole("button", { name: /^remove$/i }));
    expect(screen.getByText(/remove product\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /yes, remove/i }));

    await waitFor(() =>
      expect(screen.queryByText("Samsung S26 Ultra")).not.toBeInTheDocument(),
    );
  });

  it("shows read-only view for Business Owner (no Add Product, Edit, or Remove buttons)", async () => {
    await seedActiveBusiness();
    const { createTempProduct } = await import("@/lib/temp-store/store-api");
    await createTempProduct({
      categoryId: null,
      sku: "SKU-RO",
      name: "Read Only Item",
      unit: "Piece",
      price: "100.00",
      costPrice: "60.00",
      reorderPoint: 2,
      leadTimeDays: 0,
    });

    const user = userEvent.setup();
    renderWithProviders(<ProductsPage role="BUSINESS_ADMIN" />, {
      withStockProvider: true,
    });

    expect(await screen.findByText("Read Only Item")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /add product/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /read only item/i }));
    expect(
      screen.queryByRole("button", { name: /^edit$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^remove$/i }),
    ).not.toBeInTheDocument();
  });
});

