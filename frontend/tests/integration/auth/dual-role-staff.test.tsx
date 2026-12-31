import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/auth/LoginForm";
import { AppShell } from "@/components/layout/AppShell";
import { StaffManagement } from "@/components/settings/StaffManagement";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { mockRouter, setMockPathname, setMockSearchParams } from "../../setup";
import { renderWithProviders } from "../../helpers/render";

describe("Dual-role staff integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("validates role selection, creates Both staff with two badges, and supports Edit roles", async () => {
    const state = createFakeApiState();
    installFakeApi(state);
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

  it("sends dual-role staff to choose a role after sign-in, lets them switch pages without re-login, and keeps branch in both roles", async () => {
    const state = createFakeApiState({ session: null });
    state.locations.push({
      id: "loc-bole",
      name: "Bole",
      type: "SHOWROOM",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    const dualUser = {
      id: "u-beka",
      businessId: "biz-1",
      locationId: "loc-bole",
      name: "Beka Both",
      email: "beka@warka.test",
      role: "STOREKEEPER" as const,
      roles: ["STOREKEEPER" as const, "SALES_REP" as const],
      isActive: true,
      mustChangePassword: false,
      password: "Password123!",
      createdAt: "2026-12-01T00:00:00.000Z",
    };
    state.users.push(dualUser);
    installFakeApi(state);
    const user = userEvent.setup();

    setMockSearchParams({ role: "STOREKEEPER" });
    const loginView = renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "beka@warka.test");
    await user.type(screen.getByLabelText(/^password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/select-role"),
    );
    expect(state.session?.role).toBe("STOREKEEPER");
    expect(state.session?.user.locationId).toBe("loc-bole");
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
    expect(state.session?.role).toBe("SALES_REP");
    storeView.unmount();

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
    expect(state.session?.role).toBe("STOREKEEPER");
    salesView.unmount();
  });

  it("never shows Go to action to single-role staff", async () => {
    const state = createFakeApiState();
    installFakeApi(state);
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
