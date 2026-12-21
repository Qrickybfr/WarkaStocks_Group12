import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { RestockPage } from "@/components/restock/RestockPage";
import {
  createTempProduct,
  createTempSupplier,
  listTempPurchaseOrders,
} from "@/lib/temp-store/store-api";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Restock integration flow", () => {
  it("allows Business Owner to approve a low-stock suggestion and create a PENDING purchase order", async () => {
    await seedActiveBusiness();
    await createTempSupplier({ name: "Abyssinia Wholesale", leadTimeDays: 4 });
    await createTempProduct({
      categoryId: null,
      sku: "SKU-LOW-1",
      name: "Thermal Paper Roll",
      unit: "Roll",
      price: "120.00",
      costPrice: "80.00",
      reorderPoint: 15,
      leadTimeDays: 4,
      openingStock: 2,
      openingLocationId: "loc-main",
    });

    const user = userEvent.setup();
    renderWithProviders(<RestockPage role="BUSINESS_ADMIN" />);

    expect(
      await screen.findByText("Thermal Paper Roll"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /^approve$/i }),
    );
    await user.click(await screen.findByLabelText(/supplier/i));
    await user.click(
      await screen.findByRole("option", { name: /abyssinia wholesale/i }),
    );
    await user.click(
      await screen.findByRole("button", { name: /create pending po/i }),
    );

    await waitFor(async () => {
      const pos = await listTempPurchaseOrders();
      expect(pos).toHaveLength(1);
      expect(pos[0].status).toBe("PENDING");
      expect(pos[0].items[0]?.name).toBe("Thermal Paper Roll");
    });
  });

  it("allows Business Owner to dismiss a low-stock suggestion with a reason", async () => {
    await seedActiveBusiness();
    await createTempProduct({
      categoryId: null,
      sku: "SKU-LOW-2",
      name: "Barcode Label",
      unit: "Pack",
      price: "200.00",
      costPrice: "100.00",
      reorderPoint: 10,
      leadTimeDays: 2,
      openingStock: 1,
      openingLocationId: "loc-main",
    });

    const user = userEvent.setup();
    renderWithProviders(<RestockPage role="BUSINESS_ADMIN" />);

    expect(await screen.findByText("Barcode Label")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /dismiss/i }));
    await user.type(
      await screen.findByLabelText(/dismissal reason/i),
      "Already ordered offline",
    );
    await user.click(
      screen.getByRole("button", { name: /^dismiss$/i }),
    );

    await waitFor(() =>
      expect(screen.queryByText("Barcode Label")).not.toBeInTheDocument(),
    );
    expect(await listTempPurchaseOrders()).toHaveLength(0);
  });
});

