import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomersContainer } from "@/components/customers/CustomersContainer";
import { CustomerProfileContainer } from "@/components/customers/CustomerProfileContainer";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Customers integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates a customer, edits phone number, and hides edit/add for Owner read-only view", async () => {
    const state = createFakeApiState();
    installFakeApi(state);
    const user = userEvent.setup();

    const { unmount } = renderWithProviders(<CustomersContainer />);

    await user.click(
      await screen.findByRole("button", { name: /add customer/i }),
    );
    await user.type(
      screen.getByRole("textbox", { name: /^name/i }),
      "Abebe Kebede",
    );
    await user.type(
      screen.getByRole("textbox", { name: /^phone/i }),
      "+251911223344",
    );
    const submitBtns = screen.getAllByRole("button", { name: /^add customer$/i });
    await user.click(submitBtns[submitBtns.length - 1]);

    expect(await screen.findAllByText("Abebe Kebede")).not.toHaveLength(0);

    await user.click(
      screen.getAllByRole("button", { name: /edit abebe kebede/i })[0],
    );
    const phoneInput = screen.getByRole("textbox", { name: /^phone/i });
    await user.clear(phoneInput);
    await user.type(phoneInput, "+251922334455");
    await user.click(screen.getByRole("button", { name: /^save changes$/i }));

    expect(await screen.findAllByText("+251922334455")).not.toHaveLength(0);
    unmount();

    // Business owner read-only view
    renderWithProviders(<CustomersContainer readOnly />);
    expect(await screen.findAllByText("Abebe Kebede")).not.toHaveLength(0);
    expect(
      screen.queryByRole("button", { name: /add customer/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^edit$/i }),
    ).not.toBeInTheDocument();
  });

  it("shows customer profile with order history and total spent", async () => {
    const state = createFakeApiState();
    state.customers.push({
      id: "cust-1",
      name: "Tigist Haile",
      phone: "+251911556677",
      email: null,
      address: null,
    });
    state.products.push({
      id: "prod-c1",
      sku: "SKU-C1",
      name: "Headphones",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "400.00",
      costPrice: "200.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({ productId: "prod-c1", locationId: "loc-main", quantity: 8 });
    state.orders.push({
      id: "ord-1",
      orderNumber: "SO-0001",
      orderNo: "SO-0001",
      customerId: "cust-1",
      locationId: "loc-main",
      status: "CONFIRMED",
      total: "800.00",
      createdAt: "2026-12-01T00:00:00.000Z",
      items: [
        {
          id: "oi-1",
          productId: "prod-c1",
          productSku: "SKU-C1",
          productName: "Headphones",
          quantity: 2,
          unitPrice: "400.00",
          lineTotal: "800.00",
        },
      ],
    });
    installFakeApi(state);

    renderWithProviders(
      <CustomerProfileContainer customerId="cust-1" readOnly />,
    );

    expect(await screen.findByText("Tigist Haile")).toBeInTheDocument();
    expect(screen.getAllByText("SO-0001")).not.toHaveLength(0);
    await waitFor(() =>
      expect(screen.getAllByText("ETB 800.00")).not.toHaveLength(0),
    );
  });
});
