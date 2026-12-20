import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ExecutiveDashboardContainer } from "@/components/dashboard/ExecutiveDashboardContainer";
import { ReportsContainer } from "@/components/reports/ReportsContainer";
import { confirmTempSale, createTempCustomer, createTempProduct } from "@/lib/temp-store/store-api";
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
});

