import { ExecutiveDashboardContainer } from "@/components/dashboard/ExecutiveDashboardContainer";
import { BusinessReportContainer } from "@/components/reports/BusinessReportContainer";
import { ReportsContainer } from "@/components/reports/ReportsContainer";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Reports and Dashboard integration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders Stock Report and Sales Report (with buyer in PDF summary) from API data", async () => {
    const state = createFakeApiState();
    state.customers.push({
      id: "cust-1",
      name: "Selamawit Bekele",
      phone: "+251911000001",
      email: null,
      address: null,
    });
    state.products.push({
      id: "prod-rep",
      sku: "SKU-REP",
      name: "Wireless Mouse",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "500.00",
      costPrice: "300.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-rep",
      locationId: "loc-main",
      quantity: 7,
    });
    state.orders.push({
      id: "ord-1",
      orderNumber: "SO-0001",
      orderNo: "SO-0001",
      customerId: "cust-1",
      locationId: "loc-main",
      status: "COMPLETED",
      total: "1500.00",
      createdAt: "2026-12-01T00:00:00.000Z",
      items: [
        {
          id: "oi-1",
          productId: "prod-rep",
          productSku: "SKU-REP",
          productName: "Wireless Mouse",
          quantity: 3,
          unitPrice: "500.00",
          lineTotal: "1500.00",
        },
      ],
    });
    installFakeApi(state);

    const { unmount } = renderWithProviders(<ReportsContainer view="stock" />);
    expect(await screen.findAllByText("Wireless Mouse")).not.toHaveLength(0);
    expect(screen.getAllByText("ETB 2,100.00").length).toBeGreaterThan(0);
    unmount();

    renderWithProviders(<ReportsContainer view="sales" />);
    expect(await screen.findAllByText("Wireless Mouse")).not.toHaveLength(0);
    expect(screen.getAllByText("ETB 1,500.00")).not.toHaveLength(0);
    expect(screen.getAllByText("Selamawit Bekele")).not.toHaveLength(0);
    expect(screen.getAllByText("+251911000001")).not.toHaveLength(0);
    expect(screen.queryByText("Sales by branch")).not.toBeInTheDocument();
  });

  it("renders ExecutiveDashboardContainer derived metrics", async () => {
    const state = createFakeApiState();
    state.businesses[0].name = "Mida Mobile";
    state.session!.business!.name = "Mida Mobile";
    installFakeApi(state);

    renderWithProviders(<ExecutiveDashboardContainer role="BUSINESS_ADMIN" />);
    expect(await screen.findByText("Mida Mobile")).toBeInTheDocument();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "PO-0001" })).toHaveAttribute(
      "href",
      "/purchases/po-1",
    );
    expect(screen.getByText(/^Overdue, /)).toBeInTheDocument();
    expect(screen.getByText(/12 products checked/)).toBeInTheDocument();
  });

  it("limits the sales and purchase reports to the chosen branch", async () => {
    const state = createFakeApiState();
    state.locations[0].name = "Main";
    state.locations.push({
      id: "loc-bole",
      name: "Bole",
      type: "SHOWROOM",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    for (const [id, locationId, total] of [
      ["ord-main", "loc-main", "100.00"],
      ["ord-bole", "loc-bole", "250.00"],
    ]) {
      state.orders.push({
        id,
        orderNumber: id,
        orderNo: id,
        customerId: null,
        locationId,
        status: "COMPLETED",
        total,
        createdAt: "2026-12-01T00:00:00.000Z",
        items: [],
      });
    }
    const po = {
      poNumber: "PO-0007",
      poNo: "PO-0007",
      supplierId: "sup-1",
      supplierName: "Tech Sup",
      status: "ISSUED" as const,
      expectedDate: null,
      receivedAt: null,
      total: "4000.00",
      items: [],
    };
    state.purchaseOrders.push({ ...po, id: "po-7", locationId: "loc-bole" });
    installFakeApi(state);
    const user = userEvent.setup();

    const sales = renderWithProviders(<ReportsContainer view="sales" />);
    await user.click(await screen.findByRole("combobox", { name: "Branch" }));
    await user.click(await screen.findByRole("option", { name: "All branches" }));
    expect(await screen.findByText("Sales by branch")).toBeInTheDocument();
    expect(screen.getAllByText("ETB 350.00")).not.toHaveLength(0);

    await user.click(screen.getByRole("combobox", { name: "Branch" }));
    await user.click(await screen.findByRole("option", { name: "Bole" }));
    expect(await screen.findByRole("link", { name: "ord-bole" })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "ord-main" })).not.toBeInTheDocument(),
    );
    sales.unmount();

    renderWithProviders(<ReportsContainer view="purchases" />);
    await user.click(await screen.findByRole("combobox", { name: "Branch" }));
    await user.click(await screen.findByRole("option", { name: "Bole" }));
    expect(await screen.findByText("PO-0007")).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Branch" }));
    await user.click(await screen.findByRole("option", { name: "Main" }));
    expect(
      await screen.findByText("No purchase orders in this period"),
    ).toBeInTheDocument();
  });

  it("renders BusinessReportContainer in single-branch mode with Main store row", async () => {
    const state = createFakeApiState();
    state.products.push({
      id: "prod-br1",
      sku: "SKU-BR-1",
      name: "POS Terminal",
      categoryId: null,
      categoryName: null,
      unit: "Piece",
      price: "1000.00",
      costPrice: "600.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      isActive: true,
      imageUrl: null,
    });
    state.stockLevels.push({
      productId: "prod-br1",
      locationId: "loc-main",
      quantity: 3,
    });
    state.orders.push({
      id: "ord-br1",
      orderNumber: "SO-0001",
      orderNo: "SO-0001",
      customerId: null,
      locationId: "loc-main",
      status: "COMPLETED",
      total: "2000.00",
      createdAt: "2026-12-01T00:00:00.000Z",
      items: [
        {
          id: "oi-br1",
          productId: "prod-br1",
          productSku: "SKU-BR-1",
          productName: "POS Terminal",
          quantity: 2,
          unitPrice: "1000.00",
          lineTotal: "2000.00",
        },
      ],
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<BusinessReportContainer />);

    expect(await screen.findByText("Main Branch")).toBeInTheDocument();
    expect(screen.getAllByText("ETB 2,000.00").length).toBeGreaterThan(0);
    expect(
      screen.queryByLabelText(/filter by branch/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "7 days" }));
    expect(screen.getByRole("button", { name: "7 days" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("renders BusinessReportContainer in multi-branch mode with branch rows, Total row, and branch filter", async () => {
    const state = createFakeApiState();
    state.locations[0].name = "Main";
    state.locations.push({
      id: "loc-bole",
      name: "Bole",
      type: "SHOWROOM",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    state.purchaseOrders.push({
      id: "po-1",
      poNumber: "PO-0001",
      poNo: "PO-0001",
      supplierId: "sup-1",
      supplierName: "Tech Sup",
      locationId: "loc-bole",
      status: "RECEIVED",
      expectedDate: null,
      receivedAt: "2026-12-01T00:00:00.000Z",
      total: "4000.00",
      items: [],
    });
    installFakeApi(state);

    renderWithProviders(<BusinessReportContainer />);

    expect(await screen.findByText("Branch summary")).toBeInTheDocument();
    expect(screen.getByText("Bole")).toBeInTheDocument();
    expect(screen.getByText("Main")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getAllByText("ETB 4,000.00").length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/filter by branch/i)).toBeInTheDocument();
  });
});
