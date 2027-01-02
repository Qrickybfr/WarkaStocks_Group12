import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PurchaseDetailContainer } from "@/components/purchases/PurchaseDetailContainer";
import { PurchasesContainer } from "@/components/purchases/PurchasesContainer";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

function stateWithIssuedOrder() {
  const state = createFakeApiState();
  state.purchaseOrders.push({
    id: "po-1",
    poNumber: "PO-000001",
    poNo: "PO-000001",
    supplierId: "sup-1",
    supplierName: "ABC Supplier",
    locationId: state.locations[0].id,
    status: "ISSUED",
    expectedDate: null,
    receivedAt: null,
    total: "100.00",
    items: [
      {
        id: "line-1",
        productId: "prod-1",
        productSku: "SKU-1",
        productName: "Sugar 5kg",
        quantityOrdered: 10,
        quantityReceived: 0,
        unitCost: "10.00",
        lineTotal: "100.00",
      },
    ],
  } as (typeof state.purchaseOrders)[number]);
  return state;
}

async function fillDelivery() {
  const user = userEvent.setup();
  const good = await screen.findByLabelText(/receive quantity for sugar/i);
  await user.clear(good);
  await user.type(good, "7");
  await user.type(screen.getByLabelText(/damaged quantity for sugar/i), "2");
  await user.type(screen.getByLabelText(/extra quantity for sugar/i), "1");
  await user.type(screen.getByLabelText(/delivery note/i), "Two bags torn");
  await user.click(screen.getByRole("button", { name: /confirm received/i }));
}

describe("Delivery differences", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("records damaged and extra units and shows them, with what is outstanding, to the owner", async () => {
    const state = stateWithIssuedOrder();
    installFakeApi(state);
    const storekeeper = renderWithProviders(
      <PurchaseDetailContainer poId="po-1" role="STOREKEEPER" />,
    );
    await userEvent.click(
      await screen.findByRole("button", { name: /^received$/i }),
    );
    await fillDelivery();
    await waitFor(() =>
      expect(state.purchaseOrders[0].status).toBe("PARTIALLY_RECEIVED"),
    );
    expect(state.purchaseOrders[0].items[0].quantityReceived).toBe(7);
    storekeeper.unmount();

    renderWithProviders(
      <PurchaseDetailContainer poId="po-1" role="BUSINESS_ADMIN" />,
    );
    const deliveries = await screen.findByRole("region", { name: /deliveries/i });
    expect(within(deliveries).getByText("2 damaged")).toBeInTheDocument();
    expect(within(deliveries).getByText("1 extra")).toBeInTheDocument();
    expect(within(deliveries).getByText(/two bags torn/i)).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: /outstanding/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "3" })).toBeInTheDocument();
  });

  it("sends the note and the branch from the orders list", async () => {
    const state = stateWithIssuedOrder();
    installFakeApi(state);
    renderWithProviders(<PurchasesContainer role="STOREKEEPER" />);
    await userEvent.click(
      (await screen.findAllByRole("button", { name: /^received$/i }))[0],
    );
    await fillDelivery();
    await waitFor(() =>
      expect(state.deliveries["po-1"]?.[0]?.note).toBe("Two bags torn"),
    );
    expect(
      state.stockLevels.find((l) => l.productId === "prod-1"),
    ).toMatchObject({ locationId: state.locations[0].id, quantity: 7 });
  });
});
