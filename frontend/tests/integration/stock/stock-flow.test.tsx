import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AdjustmentPageClient } from "@/components/stock/AdjustmentPageClient";
import { StockPage } from "@/components/stock/StockPage";
import { createTempProduct } from "@/lib/temp-store/store-api";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Stock integration flow", () => {
  it("shows active products including 0-stock Out items, total across branches, and History chart tab", async () => {
    await seedActiveBusiness({ extraBranchName: "Bole Depot" });
    await createTempProduct({
      categoryId: null,
      sku: "SKU-1",
      name: "In Stock Phone",
      unit: "Piece",
      price: "1000.00",
      costPrice: "700.00",
      reorderPoint: 5,
      leadTimeDays: 0,
      openingStock: 12,
      openingLocationId: "loc-main",
    });
    await createTempProduct({
      categoryId: null,
      sku: "SKU-2",
      name: "Empty Charger",
      unit: "Piece",
      price: "200.00",
      costPrice: "100.00",
      reorderPoint: 5,
      leadTimeDays: 0,
    });

    const user = userEvent.setup();
    renderWithProviders(<StockPage role="STOREKEEPER" />, {
      withStockProvider: true,
    });

    expect(await screen.findAllByText("In Stock Phone")).not.toHaveLength(0);
    expect(screen.getAllByText("Empty Charger")).not.toHaveLength(0);
    expect(screen.getAllByText("OK")).not.toHaveLength(0);
    expect(screen.getAllByText("Out")).not.toHaveLength(0);

    // Adjust stock link points to /stock/adjust and no Add stock button exists
    expect(
      screen.getByRole("link", { name: /adjust stock/i }),
    ).toHaveAttribute("href", "/stock/adjust");
    expect(
      screen.queryByRole("button", { name: /add stock/i }),
    ).not.toBeInTheDocument();

    // History tab shows only the "Stock over time" chart card, no movements table
    await user.click(screen.getByRole("button", { name: /^history$/i }));
    expect(await screen.findByText("Stock over time")).toBeInTheDocument();
    expect(screen.getByText(/12 units in stock/i)).toBeInTheDocument();
  });

  it("rejects damage adjustment below zero in AdjustmentPageClient", async () => {
    await seedActiveBusiness();
    await createTempProduct({
      categoryId: null,
      sku: "SKU-ADJ",
      name: "Glass Bottle",
      unit: "Bottle",
      price: "50.00",
      costPrice: "25.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 3,
      openingLocationId: "loc-main",
    });

    const user = userEvent.setup();
    renderWithProviders(<AdjustmentPageClient />, {
      withStockProvider: true,
    });

    // Select product via Base UI Select trigger
    const productTrigger = await screen.findByRole("combobox", {
      name: /product/i,
    });
    await user.click(productTrigger);
    await user.click(await screen.findByText(/glass bottle \(sku-adj\)/i));

    const typeTrigger = screen.getByRole("combobox", {
      name: /adjustment type/i,
    });
    await user.click(typeTrigger);
    await user.click(await screen.findByText("Damaged stock"));

    await user.type(screen.getByRole("spinbutton"), "5");
    await user.type(screen.getByRole("textbox"), "Dropped box");
    await user.click(screen.getByRole("button", { name: /save adjustment/i }));

    await waitFor(() =>
      expect(
        screen.getByText(/cannot record 5 damaged when only 3 available/i),
      ).toBeInTheDocument(),
    );
  });
});

