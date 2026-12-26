import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RestockPage } from "@/components/restock/RestockPage";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Restock integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("allows Business Owner to approve a suggestion, creates one DRAFT PO, and shows draft already exists", async () => {
    const state = createFakeApiState({ restockDaysOfHistory: 40 });
    state.suppliers.push({
      id: "sup-1",
      name: "Abyssinia Wholesale",
      phone: "+251911000001",
      leadTimeDays: 4,
      deliveryTimeDays: 4,
    });
    state.products.push({
      id: "prod-low1",
      sku: "SKU-LOW-1",
      name: "Thermal Paper Roll",
      categoryId: null,
      categoryName: null,
      unit: "Roll",
      price: "120.00",
      costPrice: "80.00",
      reorderPoint: 15,
      leadTimeDays: 4,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-low1",
      locationId: "loc-main",
      quantity: 2,
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<RestockPage role="BUSINESS_ADMIN" />);

    expect(await screen.findByText("Thermal Paper Roll")).toBeInTheDocument();
    expect(screen.getByText(/forecast available/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^approve$/i }));
    await user.click(await screen.findByLabelText(/supplier/i));
    await user.click(
      await screen.findByRole("option", { name: /abyssinia wholesale/i }),
    );
    const createButton = await screen.findByRole("button", {
      name: /create draft po/i,
    });
    await user.dblClick(createButton);

    await waitFor(() => {
      expect(state.purchaseOrders).toHaveLength(1);
      expect(state.purchaseOrders[0].status).toBe("DRAFT");
      expect(state.purchaseOrders[0].items[0]?.productName).toBe(
        "Thermal Paper Roll",
      );
    });

    // After refetch, UI indicates a draft PO already exists and disables repeat approval
    expect(
      await screen.findByText(/draft po po-0001 already exists/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^view$/i }),
    ).toHaveAttribute("href", `/purchases/${state.purchaseOrders[0].id}`);
    expect(
      screen.getByRole("button", { name: /draft exists/i }),
    ).toBeDisabled();
  });

  it("shows Insufficient history banner when less than 28 days of sales exist", async () => {
    const state = createFakeApiState({ restockDaysOfHistory: 10 });
    state.products.push({
      id: "prod-new",
      sku: "SKU-NEW-1",
      name: "New Gadget",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "500.00",
      costPrice: "300.00",
      reorderPoint: 10,
      leadTimeDays: 3,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-new",
      locationId: "loc-main",
      quantity: 1,
    });
    installFakeApi(state);

    renderWithProviders(<RestockPage role="BUSINESS_ADMIN" />);
    expect(await screen.findByText("Insufficient history")).toBeInTheDocument();
    expect(screen.getAllByText(/10 of 28 days/i).length).toBeGreaterThan(0);
  });

  it("persists dismissal, displays dismissed suggestions, and allows restoring them", async () => {
    const state = createFakeApiState({ restockDaysOfHistory: 40 });
    state.products.push({
      id: "prod-low2",
      sku: "SKU-LOW-2",
      name: "Barcode Label",
      categoryId: null,
      categoryName: null,
      unit: "Pack",
      price: "200.00",
      costPrice: "100.00",
      reorderPoint: 10,
      leadTimeDays: 2,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-low2",
      locationId: "loc-main",
      quantity: 1,
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<RestockPage role="BUSINESS_ADMIN" />);

    expect(await screen.findByText("Barcode Label")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^dismiss$/i }));
    await user.type(
      await screen.findByLabelText(/dismissal reason/i),
      "Already ordered offline",
    );
    await user.click(screen.getByRole("button", { name: /^dismiss$/i }));

    await waitFor(() =>
      expect(screen.queryByText("Barcode Label")).not.toBeInTheDocument(),
    );
    expect(state.restockDismissals).toContain("prod-low2");
    expect(state.purchaseOrders).toHaveLength(0);

    // View dismissed suggestions and restore
    await user.click(screen.getByRole("tab", { name: /dismissed \(1\)/i }));
    expect(await screen.findByText("Barcode Label")).toBeInTheDocument();
    expect(screen.getByText(/already ordered offline/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^restore$/i }));
    await waitFor(() =>
      expect(state.restockDismissals).not.toContain("prod-low2"),
    );

    await user.click(screen.getByRole("tab", { name: /open \(1\)/i }));
    expect(await screen.findByText("Barcode Label")).toBeInTheDocument();
  });

  it("shows guidance when no suppliers exist and clears stale errors when switching actions", async () => {
    const state = createFakeApiState({ restockDaysOfHistory: 40 });
    state.suppliers.length = 0;
    state.products.push({
      id: "prod-nosup",
      sku: "SKU-NOSUP",
      name: "Thermal Scanner",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "900.00",
      costPrice: "600.00",
      reorderPoint: 10,
      leadTimeDays: 3,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-nosup",
      locationId: "loc-main",
      quantity: 1,
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<RestockPage role="BUSINESS_ADMIN" />);

    expect(await screen.findByText("Thermal Scanner")).toBeInTheDocument();

    // Open dismiss and trigger validation error
    await user.click(screen.getByRole("button", { name: /^dismiss$/i }));
    await user.click(screen.getByRole("button", { name: /^dismiss$/i }));
    expect(
      await screen.findByText(/enter a reason for dismissing/i),
    ).toBeInTheDocument();

    // Cancel and switch to approve: stale error clears and empty-suppliers hint shows
    await user.click(screen.getByRole("button", { name: /cancel dismissal/i }));
    await user.click(screen.getByRole("button", { name: /^approve$/i }));
    expect(
      screen.queryByText(/enter a reason for dismissing/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/no suppliers available yet/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /create draft po/i }),
    ).toBeDisabled();
  });
});
