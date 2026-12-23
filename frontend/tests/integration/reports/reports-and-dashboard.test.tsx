import { ExecutiveDashboardContainer } from "@/components/dashboard/ExecutiveDashboardContainer";
import { BusinessReportContainer } from "@/components/reports/BusinessReportContainer";
import { ReportsContainer } from "@/components/reports/ReportsContainer";
import {
  confirmTempSale,
  createTempCustomer,
  createTempLocation,
  createTempProduct,
  createTempPurchaseOrder,
  createTempSupplier,
  receiveTempPurchaseOrder,
} from "@/lib/temp-store/store-api";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Reports and Dashboard integration", () => {
  it("renders Stock Report and Sales Report (with buyer in PDF summary) from stored data", async () => {
    await seedActiveBusiness();
    const customer = await createTempCustomer({ name: "Selamawit Bekele" });
    const product = await createTempProduct({
      categoryId: null,
      sku: "SKU-REP",
      name: "Wireless Mouse",
      unit: "Piece",
      price: "500.00",
      costPrice: "300.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 10,
      openingLocationId: "loc-main",
    });
    await confirmTempSale({
      locationId: "loc-main",
      customerId: customer.id,
      idempotencyKey: "rep-sale-1",
      items: [{ productId: product.id, quantity: 3 }],
    });

    const { unmount } = renderWithProviders(<ReportsContainer view="stock" />);
    expect(await screen.findAllByText("Wireless Mouse")).not.toHaveLength(0);
    expect(screen.getAllByText("ETB 2,100.00").length).toBeGreaterThan(0);
    unmount();

    renderWithProviders(<ReportsContainer view="sales" />);
    expect(await screen.findAllByText("Wireless Mouse")).not.toHaveLength(0);
    expect(screen.getAllByText("ETB 1,500.00")).not.toHaveLength(0);
    // Buyer/Customer included in the print-only Sales Summary Report
    expect(screen.getByText("Selamawit Bekele")).toBeInTheDocument();
  });

  it("renders ExecutiveDashboardContainer derived metrics", async () => {
    await seedActiveBusiness({ businessName: "Mida Mobile" });
    await createTempProduct({
      categoryId: null,
      sku: "SKU-DASH",
      name: "Tablet",
      unit: "Piece",
      price: "2000.00",
      costPrice: "1500.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 4,
      openingLocationId: "loc-main",
    });

    renderWithProviders(<ExecutiveDashboardContainer role="BUSINESS_ADMIN" />);
    expect(await screen.findByText("Mida Mobile")).toBeInTheDocument();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
  });

  it("renders BusinessReportContainer in single-branch mode with Main store row", async () => {
    await seedActiveBusiness();
    const product = await createTempProduct({
      categoryId: null,
      sku: "SKU-BR-1",
      name: "POS Terminal",
      unit: "Piece",
      price: "1000.00",
      costPrice: "600.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 5,
      openingLocationId: "loc-main",
    });
    await confirmTempSale({
      locationId: "loc-main",
      customerId: null,
      idempotencyKey: "br-sale-1",
      items: [{ productId: product.id, quantity: 2 }],
    });

    const user = userEvent.setup();
    renderWithProviders(<BusinessReportContainer />);

    expect(await screen.findByText("Main store")).toBeInTheDocument();
    expect(screen.getAllByText("ETB 2,000.00").length).toBeGreaterThan(0);
    // Single-branch mode hides the Branch filter
    expect(
      screen.queryByLabelText(/filter by branch/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "7 days" }));
    expect(
      screen.getByRole("button", { name: "7 days" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("renders BusinessReportContainer in multi-branch mode with branch rows, Total row, and branch filter", async () => {
    await seedActiveBusiness();
    const bole = await createTempLocation({ name: "Bole", type: "SHOWROOM" });
    const sup = await createTempSupplier({ name: "Tech Sup", leadTimeDays: 2 });
    const po = await createTempPurchaseOrder({
      supplierName: sup.name,
      supplierId: sup.id,
      locationId: bole.id,
      expectedAt: null,
      items: [
        {
          name: "Router",
          sku: "SKU-RTR",
          categoryId: null,
          unit: "Piece",
          price: "1500.00",
          unitCost: "1000.00",
          reorderPoint: 2,
          quantityOrdered: 4,
        },
      ],
    });
    await receiveTempPurchaseOrder(po.id, { idempotencyKey: "br-po-recv-1" });

    renderWithProviders(<BusinessReportContainer />);

    expect(await screen.findByText("Branch summary")).toBeInTheDocument();
    expect(screen.getByText("Bole")).toBeInTheDocument();
    expect(screen.getByText("Main")).toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getAllByText("ETB 4,000.00").length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/filter by branch/i)).toBeInTheDocument();
  });
});

