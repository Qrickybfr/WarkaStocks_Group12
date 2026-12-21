import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BackToOwnerButton } from "@/components/auth/BackToOwnerButton";
import { ExecutiveDashboardContainer } from "@/components/dashboard/ExecutiveDashboardContainer";
import { AppShell } from "@/components/layout/AppShell";
import { StaffManagement } from "@/components/settings/StaffManagement";
import { getActiveTempSession, switchTempActiveRole } from "@/lib/temp-store/session-store";
import { mockRouter, setMockPathname } from "../../setup";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Owner sidebar role switching integration", () => {
  it("keeps dashboard clean and switches from sidebar bottom role menu in single mode", async () => {
    await seedActiveBusiness();
    setMockPathname("/dashboard");
    const user = userEvent.setup();

    const { unmount } = renderWithProviders(
      <AppShell role="BUSINESS_ADMIN" realRole="BUSINESS_ADMIN" userName="Owner">
        <ExecutiveDashboardContainer role="BUSINESS_ADMIN" realRole="BUSINESS_ADMIN" />
      </AppShell>,
    );

    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Active workspace")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /switch role, currently business owner/i }),
    );
    await user.click(
      screen.getByRole("menuitemradio", { name: /storekeeper/i }),
    );

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/stock"),
    );
    expect(getActiveTempSession()?.activeRole).toBe("STOREKEEPER");
    expect(getActiveTempSession()?.role).toBe("BUSINESS_ADMIN");
    unmount();
  });

  it("asks for a branch in multi-branch mode, locks location, and shows branch in Working as pill", async () => {
    await seedActiveBusiness({ extraBranchName: "Bole" });
    setMockPathname("/dashboard");
    const user = userEvent.setup();

    const { unmount } = renderWithProviders(
      <AppShell role="BUSINESS_ADMIN" realRole="BUSINESS_ADMIN" userName="Owner">
        <div>Dashboard</div>
      </AppShell>,
    );

    await user.click(
      await screen.findByRole("button", { name: /switch role, currently business owner/i }),
    );
    await user.click(
      screen.getByRole("menuitemradio", { name: /storekeeper/i }),
    );
    expect(
      await screen.findByText("Which branch are you working in?"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /continue/i }));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/stock"),
    );
    unmount();

    setMockPathname("/stock");
    renderWithProviders(
      <AppShell role="STOREKEEPER" realRole="BUSINESS_ADMIN" userName="Owner">
        <div>Stock content</div>
      </AppShell>,
    );

    expect(await screen.findByText(/working as storekeeper · bole/i)).toBeInTheDocument();
    expect(screen.getByText(/owner working as storekeeper/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /back to business owner/i }),
    );
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/dashboard"),
    );
    expect(getActiveTempSession()?.activeRole).toBe("BUSINESS_ADMIN");
    expect(getActiveTempSession()?.locationId).toBeNull();
  });

  it("allows sidebar role menu to switch directly between Storekeeper and Sales Rep", async () => {
    await seedActiveBusiness();
    switchTempActiveRole("STOREKEEPER");
    setMockPathname("/stock");
    const user = userEvent.setup();

    renderWithProviders(
      <AppShell role="STOREKEEPER" realRole="BUSINESS_ADMIN" userName="Owner">
        <div>Stock content</div>
      </AppShell>,
    );

    await user.click(
      screen.getByRole("button", { name: /switch role, currently storekeeper/i }),
    );
    await user.click(
      screen.getByRole("menuitemradio", { name: /sales representative/i }),
    );

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/orders/new"),
    );
    expect(getActiveTempSession()?.activeRole).toBe("SALES_REP");
  });

  it("never shows Working as pill or role switcher to a real Storekeeper", async () => {
    await seedActiveBusiness();
    setMockPathname("/stock");

    renderWithProviders(
      <AppShell role="STOREKEEPER" realRole="STOREKEEPER" userName="Dawit">
        <div>Stock content</div>
      </AppShell>,
    );

    expect(screen.queryByText(/working as/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /back to business owner/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /switch role/i }),
    ).not.toBeInTheDocument();
  });

  it("switches back to Business Owner from BackToOwnerButton on 403 page", async () => {
    await seedActiveBusiness();
    switchTempActiveRole("STOREKEEPER");
    const user = userEvent.setup();

    renderWithProviders(<BackToOwnerButton />);
    await user.click(
      screen.getByRole("button", { name: /back to business owner/i }),
    );

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/dashboard"),
    );
    expect(getActiveTempSession()?.activeRole).toBe("BUSINESS_ADMIN");
  });

  it("shows sidebar role switcher hint in StaffManagement empty state", async () => {
    await seedActiveBusiness();
    const { readTempDatabase, writeTempDatabase } = await import(
      "@/lib/temp-store/storage"
    );
    writeTempDatabase({ ...readTempDatabase(), users: [] });
    renderWithProviders(<StaffManagement />);

    expect(
      await screen.findByText(
        /working alone\? switch roles from the bottom of the left navigation bar to open the storekeeper and sales pages\. add staff when you hire people\./i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add staff/i })).toBeInTheDocument();
  });
});
