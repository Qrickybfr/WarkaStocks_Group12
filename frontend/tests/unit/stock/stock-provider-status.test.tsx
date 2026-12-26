import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PendingApprovalView } from "@/components/auth/PendingApprovalView";
import { StockProvider } from "@/lib/hooks/inventory/use-stocks";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("StockProvider business status gating", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("does not call /locations, /stock, or /stock/movements for a PENDING business", async () => {
    const state = createFakeApiState({
      businesses: [
        {
          id: "biz-pending",
          name: "Pending Co",
          status: "PENDING",
          phone: null,
          address: null,
          ownerName: "Owner",
          ownerEmail: "owner@pending.et",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
    });
    state.session = {
      user: { ...state.users[0], businessId: "biz-pending" },
      role: "BUSINESS_ADMIN",
      business: { id: "biz-pending", name: "Pending Co", status: "PENDING" },
    };
    const { fetchMock } = installFakeApi(state);

    renderWithProviders(
      <StockProvider>
        <PendingApprovalView />
      </StockProvider>,
    );

    expect(
      await screen.findByText(/your application is under review/i),
    ).toBeInTheDocument();

    await waitFor(() => {
      const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(calledUrls.some((u) => u.includes("/auth/me"))).toBe(true);
      expect(calledUrls.some((u) => u.includes("/locations"))).toBe(false);
      expect(calledUrls.some((u) => u.includes("/stock"))).toBe(false);
    });
  });

  it("does not call /locations, /stock, or /stock/movements for a SUSPENDED/REJECTED business", async () => {
    const state = createFakeApiState({
      businesses: [
        {
          id: "biz-suspended",
          name: "Suspended Co",
          status: "SUSPENDED",
          phone: null,
          address: null,
          ownerName: "Owner",
          ownerEmail: "owner@suspended.et",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
    });
    state.session = {
      user: { ...state.users[0], businessId: "biz-suspended" },
      role: "BUSINESS_ADMIN",
      business: {
        id: "biz-suspended",
        name: "Suspended Co",
        status: "SUSPENDED",
      },
    };
    const { fetchMock } = installFakeApi(state);

    renderWithProviders(
      <StockProvider>
        <PendingApprovalView />
      </StockProvider>,
    );

    expect(
      await screen.findByText(/your application is under review/i),
    ).toBeInTheDocument();

    await waitFor(() => {
      const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(calledUrls.some((u) => u.includes("/auth/me"))).toBe(true);
      expect(calledUrls.some((u) => u.includes("/locations"))).toBe(false);
      expect(calledUrls.some((u) => u.includes("/stock"))).toBe(false);
    });
  });

  it("fetches /locations, /stock, and /stock/movements for an ACTIVE business", async () => {
    const state = createFakeApiState();
    const { fetchMock } = installFakeApi(state);

    renderWithProviders(
      <StockProvider>
        <div>Active workspace</div>
      </StockProvider>,
    );

    expect(await screen.findByText("Active workspace")).toBeInTheDocument();

    await waitFor(() => {
      const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(calledUrls.some((u) => u.includes("/locations"))).toBe(true);
      expect(calledUrls.some((u) => u.includes("/stock"))).toBe(true);
      expect(calledUrls.some((u) => u.includes("/stock/movements"))).toBe(true);
    });
  });
});
