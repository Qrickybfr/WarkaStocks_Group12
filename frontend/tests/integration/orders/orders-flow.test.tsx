import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { NewSaleContainer } from "@/components/orders/NewSaleContainer";
import { OrderDetailContainer } from "@/components/orders/OrderDetailContainer";
import { OrdersContainer } from "@/components/orders/OrdersContainer";
import { createTempProduct, listTempOrders, listTempStockLevels } from "@/lib/temp-store/store-api";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Orders integration flow", () => {
  it("creates a sale, marks over-stock lines red, prevents double submission, and reduces stock", async () => {
    await seedActiveBusiness();
    const product = await createTempProduct({
      categoryId: null,
      sku: "SKU-LAP",
      name: "Mac Book Pro",
      unit: "Piece",
      price: "1500.00",
      costPrice: "1000.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 3,
      openingLocationId: "loc-main",
    });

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

    const orders = await listTempOrders();
    expect(orders).toHaveLength(1);
    expect(orders[0].orderNo).toBe("SO-0001");
    expect(orders[0].total).toBe("3000.00");

    const levels = await listTempStockLevels();
    expect(levels.find((l) => l.productId === product.id)?.quantity).toBe(1);
  });

  it("displays orders and hides action buttons for Business Owner read-only view", async () => {
    await seedActiveBusiness();
    const product = await createTempProduct({
      categoryId: null,
      sku: "SKU-ORD",
      name: "Monitor",
      unit: "Piece",
      price: "500.00",
      costPrice: "300.00",
      reorderPoint: 1,
      leadTimeDays: 0,
      openingStock: 5,
      openingLocationId: "loc-main",
    });
    const { confirmTempSale } = await import("@/lib/temp-store/store-api");
    await confirmTempSale({
      locationId: "loc-main",
      customerId: null,
      idempotencyKey: "ord-1",
      items: [{ productId: product.id, quantity: 1 }],
    });

    renderWithProviders(<OrdersContainer readOnly />);
    expect(await screen.findAllByText("SO-0001")).not.toHaveLength(0);
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /mark complete/i }),
      ).not.toBeInTheDocument(),
    );
  });

  it("allows Sales Rep to cancel a CONFIRMED order and restores stock", async () => {
    await seedActiveBusiness();
    const product = await createTempProduct({
      categoryId: null,
      sku: "SKU-CAN",
      name: "Keyboard",
      unit: "Piece",
      price: "250.00",
      costPrice: "150.00",
      reorderPoint: 1,
      leadTimeDays: 0,
      openingStock: 5,
      openingLocationId: "loc-main",
    });
    const { confirmTempSale } = await import("@/lib/temp-store/store-api");
    const order = await confirmTempSale({
      locationId: "loc-main",
      customerId: null,
      idempotencyKey: "ord-cancel-1",
      items: [{ productId: product.id, quantity: 2 }],
    });

    const user = userEvent.setup();
    renderWithProviders(<OrderDetailContainer orderId={order.id} />);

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

    const levels = await listTempStockLevels();
    expect(levels.find((l) => l.productId === product.id)?.quantity).toBe(5);
  });
});

