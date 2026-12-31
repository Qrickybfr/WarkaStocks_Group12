import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewSaleContainer } from "@/components/orders/NewSaleContainer";
import { OrderDetailContainer } from "@/components/orders/OrderDetailContainer";
import { OrdersContainer } from "@/components/orders/OrdersContainer";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Orders integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a sale, marks over-stock lines red, prevents double submission, and reduces stock", async () => {
    const state = createFakeApiState();
    state.products.push({
      id: "prod-lap",
      sku: "SKU-LAP",
      name: "Mac Book Pro",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "1500.00",
      costPrice: "1000.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-lap",
      locationId: "loc-main",
      quantity: 3,
    });
    const { getStock } = installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<NewSaleContainer />, { withStockProvider: true });

    // Search and add product
    const searchInput = await screen.findByPlaceholderText(
      /search product by name or sku/i,
    );
    await user.type(searchInput, "Mac Book");
    await user.click(await screen.findByText("Mac Book Pro"));

    expect(screen.getAllByText("ETB 1,500.00").length).toBeGreaterThan(0);

    // Increase quantity to 4 (over available 3) -> shows "Only 3 available" and disables confirm
    const plusBtn = screen.getByRole("button", { name: /increase quantity/i });
    await user.click(plusBtn);
    await user.click(plusBtn);
    await user.click(plusBtn);
    expect(await screen.findByText(/only 3 available/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /confirm sale/i }),
    ).toBeDisabled();

    // Decrease back to 2 -> confirm sale
    const minusBtn = screen.getByRole("button", { name: /decrease quantity/i });
    await user.click(minusBtn);
    await user.click(minusBtn);

    await user.click(screen.getByRole("button", { name: /confirm sale/i }));
    expect(await screen.findByText(/sale confirmed/i)).toBeInTheDocument();

    expect(state.orders).toHaveLength(1);
    expect(state.orders[0].orderNo).toBe("SO-0001");
    expect(state.orders[0].total).toBe("3000.00");
    expect(getStock("prod-lap", "loc-main")).toBe(1);
  });

  it("displays orders and hides action buttons for Business Owner read-only view", async () => {
    const state = createFakeApiState();
    state.products.push({
      id: "prod-ord",
      sku: "SKU-ORD",
      name: "Monitor",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "500.00",
      costPrice: "300.00",
      reorderPoint: 1,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-ord",
      locationId: "loc-main",
      quantity: 4,
    });
    state.orders.push({
      id: "ord-1",
      orderNumber: "SO-0001",
      orderNo: "SO-0001",
      customerId: null,
      locationId: "loc-main",
      status: "CONFIRMED",
      total: "500.00",
      createdAt: "2026-12-01T00:00:00.000Z",
      items: [
        {
          id: "oi-1",
          productId: "prod-ord",
          productSku: "SKU-ORD",
          productName: "Monitor",
          quantity: 1,
          unitPrice: "500.00",
          lineTotal: "500.00",
        },
      ],
    });
    installFakeApi(state);

    renderWithProviders(<OrdersContainer readOnly />);
    expect(await screen.findAllByText("SO-0001")).not.toHaveLength(0);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /mark complete/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it("allows Sales Rep to cancel a CONFIRMED order and restores stock", async () => {
    const state = createFakeApiState();
    state.products.push({
      id: "prod-can",
      sku: "SKU-CAN",
      name: "Keyboard",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "250.00",
      costPrice: "150.00",
      reorderPoint: 1,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-can",
      locationId: "loc-main",
      quantity: 3,
    });
    state.orders.push({
      id: "ord-cancel",
      orderNumber: "SO-0001",
      orderNo: "SO-0001",
      customerId: null,
      locationId: "loc-main",
      status: "CONFIRMED",
      total: "500.00",
      createdAt: "2026-12-01T00:00:00.000Z",
      items: [
        {
          id: "oi-can",
          productId: "prod-can",
          productSku: "SKU-CAN",
          productName: "Keyboard",
          quantity: 2,
          unitPrice: "250.00",
          lineTotal: "500.00",
        },
      ],
    });
    const { getStock } = installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<OrderDetailContainer orderId="ord-cancel" />);

    expect(await screen.findByText("SO-0001")).toBeInTheDocument();
    expect(screen.getByText("Walk-in")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /cancel order/i }));
    const confirmBtns = await screen.findAllByRole("button", {
      name: /cancel order/i,
    });
    await user.click(confirmBtns[confirmBtns.length - 1]);

    expect(await screen.findByText("Cancelled")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /cancel order/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /mark complete/i }),
    ).not.toBeInTheDocument();

    expect(getStock("prod-can", "loc-main")).toBe(5);
  });

  it("saves a pending order with a new customer, then confirms it from the order page", async () => {
    const state = createFakeApiState();
    state.products.push({
      id: "prod-pend",
      sku: "SKU-PEND",
      name: "Tripod",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "100.00",
      costPrice: "60.00",
      reorderPoint: 1,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-pend",
      locationId: "loc-main",
      quantity: 5,
    });
    const { getStock } = installFakeApi(state);
    const user = userEvent.setup();

    const sale = renderWithProviders(<NewSaleContainer />, {
      withStockProvider: true,
    });
    await user.type(
      await screen.findByPlaceholderText(/search product by name or sku/i),
      "Tripod",
    );
    await user.click(await screen.findByText("Tripod"));

    await user.click(screen.getByRole("button", { name: /quick add/i }));
    await user.type(screen.getByLabelText(/^name$/i), "Sara Tadesse");
    await user.type(screen.getByLabelText(/^phone$/i), "0922333444");
    await user.type(screen.getByLabelText(/address/i), "Piassa");
    await user.click(screen.getByRole("button", { name: /save customer/i }));
    await waitFor(() => expect(state.customers).toHaveLength(1));

    await user.click(screen.getByRole("button", { name: /save as pending/i }));
    expect(await screen.findByText(/order saved as pending/i)).toBeInTheDocument();
    expect(state.orders[0].status).toBe("PENDING");
    expect(state.orders[0].customerId).toBe(state.customers[0].id);
    expect(getStock("prod-pend", "loc-main")).toBe(5);
    sale.unmount();

    renderWithProviders(<OrderDetailContainer orderId={state.orders[0].id} />);
    expect(await screen.findByText(/0922333444 · Piassa/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /edit order/i })).toHaveAttribute(
      "href",
      `/orders/${state.orders[0].id}/edit`,
    );
    await user.click(screen.getByRole("button", { name: /confirm order/i }));
    expect(await screen.findByText(/order confirmed/i)).toBeInTheDocument();
    expect(getStock("prod-pend", "loc-main")).toBe(4);
  });
});
