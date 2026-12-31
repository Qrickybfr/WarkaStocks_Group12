import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewPurchaseContainer } from "@/components/purchases/NewPurchaseContainer";
import { PurchasesContainer } from "@/components/purchases/PurchasesContainer";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { mockRouter } from "../../setup";
import { renderWithProviders } from "../../helpers/render";

describe("Purchases integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("creates and issues a purchase order, then Received adds stock", async () => {
    const state = createFakeApiState();
    const { getStock } = installFakeApi(state);
    const user = userEvent.setup();

    const { unmount } = renderWithProviders(<NewPurchaseContainer />);

    await user.type(
      await screen.findByLabelText(/supplier \*/i),
      "Ethio Tech Supply",
    );
    await user.type(
      screen.getByLabelText(/supplier phone \*/i),
      "+251911223344",
    );
    await user.type(screen.getByLabelText(/^sku \*/i), "SKU-PO-1");
    await user.type(screen.getByLabelText(/product name \*/i), "Router Pro");
    await user.type(screen.getByLabelText(/unit \*/i), "Piece");
    await user.type(screen.getByLabelText(/selling price \*/i), "3000");
    await user.type(screen.getByLabelText(/unit cost \*/i), "2000");
    const qtyInput = screen.getByLabelText(/quantity ordered \*/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, "15");

    await user.click(screen.getByRole("button", { name: /issue order/i }));

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/purchases"),
    );

    expect(state.purchaseOrders).toHaveLength(1);
    expect(state.purchaseOrders[0].status).toBe("ISSUED");
    expect(state.products).toHaveLength(1);
    expect(getStock(state.products[0].id, "loc-main")).toBe(0);
    unmount();

    // Owner sees Cancel and Suppliers tab, but NOT Received
    const ownerView = renderWithProviders(
      <PurchasesContainer role="BUSINESS_ADMIN" />,
    );
    expect(await screen.findByText("PO-0001")).toBeInTheDocument();
    expect(screen.getByText("Ethio Tech Supply")).toBeInTheDocument();
    expect(screen.getByText("ETB 30,000.00")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /suppliers/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^cancel$/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^received$/i }),
    ).not.toBeInTheDocument();
    ownerView.unmount();

    // Storekeeper sees Received (no Cancel, no Suppliers tab) and confirms receipt
    renderWithProviders(<PurchasesContainer role="STOREKEEPER" />);
    expect(await screen.findByText("PO-0001")).toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: /suppliers/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^cancel$/i }),
    ).not.toBeInTheDocument();

    const headers = screen
      .getAllByRole("columnheader")
      .map((h) => h.textContent?.trim());
    expect(headers).toEqual([
      "PO #",
      "Supplier",
      "Expected",
      "Received / ordered",
      "Amount",
      "Status",
      "Actions",
    ]);

    await user.click(screen.getByRole("button", { name: /^received$/i }));
    expect(
      await screen.findByText(/enter received quantities for 1 item/i),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /confirm received/i }),
    );

    await waitFor(() => {
      expect(getStock(state.products[0].id, "loc-main")).toBe(15);
    });
  });

  it("cancels an ISSUED order as Owner and removes action buttons permanently", async () => {
    const state = createFakeApiState();
    state.purchaseOrders.push({
      id: "po-cancel",
      poNumber: "PO-0001",
      poNo: "PO-0001",
      supplierId: "sup-1",
      supplierName: "S1",
      locationId: "loc-main",
      status: "ISSUED",
      expectedDate: null,
      receivedAt: null,
      total: "250.00",
      items: [
        {
          id: "poi-c",
          productId: "prod-c",
          productSku: "SKU-C",
          productName: "Cancel Item",
          quantityOrdered: 5,
          quantityReceived: 0,
          unitCost: "50.00",
          lineTotal: "250.00",
        },
      ],
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<PurchasesContainer role="BUSINESS_ADMIN" />);

    await user.click(await screen.findByRole("button", { name: /^cancel$/i }));
    expect(
      await screen.findByText(/cancel this order\? this cannot be undone\./i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /cancel order/i }));

    await waitFor(() =>
      expect(screen.getAllByText("Cancelled").length).toBeGreaterThan(0),
    );
    expect(
      screen.queryByRole("button", { name: /^received$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^cancel$/i }),
    ).not.toBeInTheDocument();
  });

  it("scopes Storekeeper to their own branch purchase orders in multi-branch mode", async () => {
    const state = createFakeApiState();
    state.locations.push({
      id: "loc-bole",
      name: "Bole",
      type: "SHOWROOM",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    state.session = {
      user: { ...state.users[0], role: "STOREKEEPER", roles: ["STOREKEEPER"], locationId: "loc-main" },
      role: "STOREKEEPER",
      business: state.session!.business,
    };
    state.purchaseOrders.push(
      {
        id: "po-main",
        poNumber: "PO-0001",
        poNo: "PO-0001",
        supplierId: "sup-1",
        supplierName: "S1",
        locationId: "loc-main",
        status: "ISSUED",
        expectedDate: null,
        receivedAt: null,
        total: "250.00",
        items: [
          {
            id: "poi-1",
            productId: "prod-1",
            productSku: "SKU-MAIN",
            productName: "Main Item",
            quantityOrdered: 5,
            quantityReceived: 0,
            unitCost: "50.00",
            lineTotal: "250.00",
          },
        ],
      },
      {
        id: "po-bole",
        poNumber: "PO-0002",
        poNo: "PO-0002",
        supplierId: "sup-1",
        supplierName: "S1",
        locationId: "loc-bole",
        status: "ISSUED",
        expectedDate: null,
        receivedAt: null,
        total: "300.00",
        items: [
          {
            id: "poi-2",
            productId: "prod-2",
            productSku: "SKU-BOLE",
            productName: "Bole Item",
            quantityOrdered: 3,
            quantityReceived: 0,
            unitCost: "100.00",
            lineTotal: "300.00",
          },
        ],
      },
    );
    installFakeApi(state);

    renderWithProviders(<PurchasesContainer role="STOREKEEPER" />);
    expect(await screen.findByText("PO-0001")).toBeInTheDocument();
    expect(screen.queryByText("PO-0002")).not.toBeInTheDocument();
  });
});
