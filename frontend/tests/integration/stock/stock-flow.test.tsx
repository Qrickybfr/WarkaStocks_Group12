import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdjustmentPageClient } from "@/components/stock/AdjustmentPageClient";
import { StockPage } from "@/components/stock/StockPage";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Stock integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows active products including 0-stock Out items, total across branches, and History chart tab", async () => {
    const state = createFakeApiState();
    state.locations.push({
      id: "loc-bole",
      name: "Bole Depot",
      type: "DEPOT",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    state.products.push(
      {
        id: "prod-1",
        sku: "SKU-1",
        name: "In Stock Phone",
        categoryId: null,
        categoryName: null,
        unit: "Piece",
        price: "1000.00",
        costPrice: "700.00",
        reorderPoint: 5,
        leadTimeDays: 0,
        isActive: true,
        imageUrl: null,
      },
      {
        id: "prod-2",
        sku: "SKU-2",
        name: "Empty Charger",
        categoryId: null,
        categoryName: null,
        unit: "Piece",
        price: "200.00",
        costPrice: "100.00",
        reorderPoint: 5,
        leadTimeDays: 0,
        isActive: true,
        imageUrl: null,
      },
    );
    state.stockLevels.push({
      productId: "prod-1",
      locationId: "loc-main",
      quantity: 12,
    });
    state.movements.push({
      id: "mov-1",
      productId: "prod-1",
      locationId: "loc-main",
      type: "OPENING_IMPORT",
      quantity: 12,
      note: "Opening stock",
      createdAt: new Date().toISOString(),
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<StockPage role="STOREKEEPER" />, {
      withStockProvider: true,
    });

    expect(await screen.findAllByText("In Stock Phone")).not.toHaveLength(0);
    expect(screen.getAllByText("Empty Charger")).not.toHaveLength(0);
    expect(screen.getAllByText("OK")).not.toHaveLength(0);
    expect(screen.getAllByText("Out")).not.toHaveLength(0);

    expect(
      screen.getByRole("link", { name: /adjust stock/i }),
    ).toHaveAttribute("href", "/stock/adjust");
    expect(
      screen.queryByRole("button", { name: /add stock/i }),
    ).not.toBeInTheDocument();

    // Depot and showroom quantities side by side, then the total.
    const row = screen.getByRole("row", { name: /in stock phone/i });
    expect(
      within(row).getAllByRole("cell").slice(1, 4).map((cell) => cell.textContent),
    ).toEqual(["0", "12", "12 Piece"]);
    expect(
      screen.getByRole("columnheader", { name: /bole depot\s*depot/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^history$/i }));
    expect(await screen.findByText("Stock over time")).toBeInTheDocument();
    expect(screen.getByText(/12 units in stock/i)).toBeInTheDocument();
  });

  it("rejects damage adjustment below zero in AdjustmentPageClient", async () => {
    const state = createFakeApiState();
    state.products.push({
      id: "prod-adj",
      sku: "SKU-ADJ",
      name: "Glass Bottle",
      categoryId: null,
      categoryName: null,
      unit: "Bottle",
      price: "50.00",
      costPrice: "25.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-adj",
      locationId: "loc-main",
      quantity: 3,
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<AdjustmentPageClient />, {
      withStockProvider: true,
    });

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

  it("allows valid damaged quantity and physical count adjustments in AdjustmentPageClient", async () => {
    const state = createFakeApiState();
    state.products.push({
      id: "prod-mida",
      sku: "MIDA-010",
      name: "MIDA Phone 10",
      categoryId: null,
      categoryName: null,
      unit: "pcs",
      price: "1500.00",
      costPrice: "1000.00",
      reorderPoint: 5,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-mida",
      locationId: "loc-main",
      quantity: 10,
    });
    const { getStock } = installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<AdjustmentPageClient />, {
      withStockProvider: true,
    });

    const productTrigger = await screen.findByRole("combobox", {
      name: /product/i,
    });
    await user.click(productTrigger);
    await user.click(await screen.findByText(/mida phone 10 \(mida-010\)/i));

    const typeTrigger = screen.getByRole("combobox", {
      name: /adjustment type/i,
    });
    await user.click(typeTrigger);
    await user.click(await screen.findByText("Damaged stock"));

    const qtyInput = screen.getByRole("spinbutton");
    expect(qtyInput).toHaveAttribute("min", "1");

    await user.type(qtyInput, "0");
    await user.type(screen.getByRole("textbox"), "Broken screen");
    await user.click(screen.getByRole("button", { name: /save adjustment/i }));
    expect(
      await screen.findByText(/damaged quantity must be at least 1/i),
    ).toBeInTheDocument();

    await user.clear(qtyInput);
    await user.type(qtyInput, "3");
    await user.click(screen.getByRole("button", { name: /save adjustment/i }));

    await waitFor(() => {
      expect(getStock("prod-mida", "loc-main")).toBe(7);
    });

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /save adjustment/i }),
      ).not.toBeDisabled(),
    );
    await user.click(typeTrigger);
    const physicalCountOption = await screen.findByRole("option", {
      name: "Physical stock count",
    });
    await waitFor(() =>
      expect(getComputedStyle(physicalCountOption).pointerEvents).not.toBe(
        "none",
      ),
    );
    await user.click(physicalCountOption);
    expect(qtyInput).toHaveAttribute("min", "0");

    await user.clear(qtyInput);
    await user.type(qtyInput, "0");
    await user.click(screen.getByRole("button", { name: /save adjustment/i }));

    await waitFor(() => {
      expect(getStock("prod-mida", "loc-main")).toBe(0);
    });
  });
});
