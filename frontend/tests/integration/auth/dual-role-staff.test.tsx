import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LoginForm } from "@/components/auth/LoginForm";
import { AppShell } from "@/components/layout/AppShell";
import { StaffManagement } from "@/components/settings/StaffManagement";
import {
  getActiveTempSession,
  logoutTempAuth,
} from "@/lib/temp-store/session-store";
import {
  confirmTempSale,
  createTempLocation,
  createTempProduct,
  createTempStaffUser,
  listTempOrders,
  listTempProducts,
  updateTempStaffUser,
} from "@/lib/temp-store/store-api";
import { mockRouter, setMockPathname, setMockSearchParams } from "../../setup";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Dual-role staff integration flow", () => {
  it("validates role selection, creates Both staff with two badges, and supports Edit roles", async () => {
    await seedActiveBusiness();
    const user = userEvent.setup();

    renderWithProviders(<StaffManagement />);
    await user.click(
      await screen.findByRole("button", { name: /add team member/i }),
    );
    await user.type(screen.getByLabelText(/full name/i), "Hanna Dual");
    await user.type(
      screen.getByRole("textbox", { name: /^email/i }),
      "hanna@warka.test",
    );

    // Default none selected -> validation message
    await user.click(screen.getByRole("button", { name: /^done$/i }));
    expect(
      await screen.findByText(/please select at least one role/i),
    ).toBeInTheDocument();

    // Select Both -> creates staff with both role badges
    await user.click(screen.getByRole("radio", { name: /^both$/i }));
    await user.click(screen.getByRole("button", { name: /^done$/i }));
    expect(
      (await screen.findAllByText(/temporary password/i)).length,
    ).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /^close$/i }));

    expect(await screen.findAllByText("Hanna Dual")).not.toHaveLength(0);
    expect(
      screen.getAllByText("Storekeeper and Sales Representative").length,
    ).toBeGreaterThan(0);

    // Edit roles back to Sales Representative only
    const editButtons = screen.getAllByRole("button", { name: /^edit$/i });
    await user.click(editButtons[editButtons.length - 1]);
    await user.click(
      screen.getByRole("radio", { name: /^sales representative$/i }),
    );
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(
      await screen.findByText(/updated hanna dual's roles to sales representative/i),
    ).toBeInTheDocument();
  });

  it("allows dual-role staff to sign in on either card, switch pages without re-login, and keeps branch in both roles", async () => {
    await seedActiveBusiness();
    const bole = await createTempLocation({ name: "Bole", type: "SHOWROOM" });
    const { user: dualUser, temporaryPassword } = await createTempStaffUser({
      name: "Beka Both",
      email: "beka@warka.test",
      roles: ["STOREKEEPER", "SALES_REP"],
      locationId: bole.id,
    });
    await logoutTempAuth();
    const user = userEvent.setup();

    setMockSearchParams({ role: "STOREKEEPER" });
    const loginView = renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "beka@warka.test");
    await user.type(screen.getByLabelText(/^password/i), temporaryPassword);
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/stock"),
    );
    expect(getActiveTempSession()?.activeRole).toBe("STOREKEEPER");
    expect(getActiveTempSession()?.locationId).toBe(bole.id);
    loginView.unmount();

    // On Storekeeper page -> Go to Sales Representative's page switches to /orders/new
    setMockPathname("/stock");
    const storeView = renderWithProviders(
      <AppShell
        role="STOREKEEPER"
        realRole="STOREKEEPER"
        realRoles={["STOREKEEPER", "SALES_REP"]}
        userName="Beka Both"
      >
        <div>Stock page</div>
      </AppShell>,
    );
    const goToSalesBtn = await screen.findByRole("button", {
      name: /go to sales representative's page/i,
    });
    await user.click(goToSalesBtn);
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/orders/new"),
    );
    expect(getActiveTempSession()?.activeRole).toBe("SALES_REP");
    expect(getActiveTempSession()?.locationId).toBe(bole.id);
    storeView.unmount();

    // Create product and sale in the same assigned branch
    const prod = await createTempProduct({
      categoryId: null,
      sku: "SKU-DUAL-1",
      name: "Dual Item",
      unit: "Piece",
      price: "150.00",
      costPrice: "90.00",
      reorderPoint: 2,
      leadTimeDays: 0,
      openingStock: 5,
      openingLocationId: bole.id,
    });
    await confirmTempSale({
      locationId: bole.id,
      customerId: null,
      idempotencyKey: "dual-sale-1",
      items: [{ productId: prod.id, quantity: 1 }],
    });
    expect(await listTempProducts()).toHaveLength(1);
    const orders = await listTempOrders();
    expect(orders[0]?.locationId).toBe(bole.id);

    // On Sales page -> Go to Storekeeper's page switches back to /stock
    setMockPathname("/orders/new");
    const salesView = renderWithProviders(
      <AppShell
        role="SALES_REP"
        realRole="STOREKEEPER"
        realRoles={["STOREKEEPER", "SALES_REP"]}
        userName="Beka Both"
      >
        <div>New sale</div>
      </AppShell>,
    );
    const goToStoreBtn = await screen.findByRole("button", {
      name: /go to storekeeper's page/i,
    });
    await user.click(goToStoreBtn);
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/stock"),
    );
    expect(getActiveTempSession()?.activeRole).toBe("STOREKEEPER");
    salesView.unmount();

    // Removing STOREKEEPER while working in it falls back to SALES_REP
    await updateTempStaffUser(dualUser.id, { roles: ["SALES_REP"] });
    expect(getActiveTempSession()?.activeRole).toBe("SALES_REP");
    expect(getActiveTempSession()?.roles).toEqual(["SALES_REP"]);
  });

  it("never shows Go to action to single-role staff", async () => {
    await seedActiveBusiness();
    setMockPathname("/stock");

    renderWithProviders(
      <AppShell
        role="STOREKEEPER"
        realRole="STOREKEEPER"
        realRoles={["STOREKEEPER"]}
        userName="Single Staff"
      >
        <div>Stock page</div>
      </AppShell>,
    );

    expect(
      screen.queryByRole("button", { name: /go to sales representative's page/i }),
    ).not.toBeInTheDocument();
  });
});

