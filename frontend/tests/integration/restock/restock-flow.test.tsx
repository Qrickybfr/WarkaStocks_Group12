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

  it("allows Business Owner to approve a low-stock suggestion and create a purchase order", async () => {
    const state = createFakeApiState();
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

    expect(
      await screen.findByText("Thermal Paper Roll"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^approve$/i }));
    await user.click(await screen.findByLabelText(/supplier/i));
    await user.click(
      await screen.findByRole("option", { name: /abyssinia wholesale/i }),
    );
    await user.click(
      await screen.findByRole("button", { name: /create pending po/i }),
    );

    await waitFor(() => {
      expect(state.purchaseOrders).toHaveLength(1);
      expect(state.purchaseOrders[0].items[0]?.productName).toBe(
        "Thermal Paper Roll",
      );
    });
  });

  it("allows Business Owner to dismiss a low-stock suggestion with a reason", async () => {
    const state = createFakeApiState();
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
    await user.click(screen.getByRole("button", { name: /dismiss/i }));
    await user.type(
      await screen.findByLabelText(/dismissal reason/i),
      "Already ordered offline",
    );
    await user.click(screen.getByRole("button", { name: /^dismiss$/i }));

    await waitFor(() =>
      expect(screen.queryByText("Barcode Label")).not.toBeInTheDocument(),
    );
    expect(state.purchaseOrders).toHaveLength(0);
  });
});
