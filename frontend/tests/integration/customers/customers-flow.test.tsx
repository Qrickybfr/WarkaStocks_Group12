import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CustomersContainer } from "@/components/customers/CustomersContainer";
import { CustomerProfileContainer } from "@/components/customers/CustomerProfileContainer";
import { confirmTempSale, createTempCustomer, createTempProduct } from "@/lib/temp-store/store-api";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Customers integration flow", () => {
  it("creates a customer, edits phone number, and hides edit/add for Owner read-only view", async () => {
    await seedActiveBusiness();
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
    await seedActiveBusiness();
    const customer = await createTempCustomer({
      name: "Tigist Haile",
      phone: "+251911556677",
    });
    const product = await createTempProduct({
      categoryId: null,
      sku: "SKU-C1",
      name: "Headphones",
      unit: "Piece",
      price: "400.00",
      costPrice: "200.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 10,
      openingLocationId: "loc-main",
    });
    await confirmTempSale({
      locationId: "loc-main",
      customerId: customer.id,
      idempotencyKey: "cust-ord-1",
      items: [{ productId: product.id, quantity: 2 }],
    });

    renderWithProviders(
      <CustomerProfileContainer customerId={customer.id} readOnly />,
    );

    expect(await screen.findByText("Tigist Haile")).toBeInTheDocument();
    expect(screen.getAllByText("SO-0001")).not.toHaveLength(0);
    await waitFor(() =>
      expect(screen.getAllByText("ETB 800.00")).not.toHaveLength(0),
    );
  });
});

