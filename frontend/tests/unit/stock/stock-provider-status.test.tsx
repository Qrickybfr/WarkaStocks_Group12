import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PendingApprovalView } from "@/components/auth/PendingApprovalView";
import { StockProvider } from "@/lib/hooks/inventory/use-stocks";
import { syncRealSessionToTempBridge } from "@/lib/temp-store/session-store";
import { renderWithProviders } from "../../helpers/render";
import { resetTempStore } from "../../helpers/temp-store";

describe("StockProvider business status gating", () => {
  const prevMockStock = process.env.NEXT_PUBLIC_USE_MOCK_STOCK;

  beforeEach(() => {
    resetTempStore();
    process.env.NEXT_PUBLIC_USE_MOCK_STOCK = "false";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (prevMockStock === undefined) {
      delete process.env.NEXT_PUBLIC_USE_MOCK_STOCK;
    } else {
      process.env.NEXT_PUBLIC_USE_MOCK_STOCK = prevMockStock;
    }
  });

  it("does not call /locations, /stock, or /stock/movements for a PENDING business", async () => {
    syncRealSessionToTempBridge({
      role: "BUSINESS_ADMIN",
      realRole: "BUSINESS_ADMIN",
      realRoles: ["BUSINESS_ADMIN"],
      business: {
        id: "biz-pending",
        name: "Pending Co",
        status: "PENDING",
      },
    });

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(
      <StockProvider>
        <PendingApprovalView />
      </StockProvider>,
    );

    expect(
      await screen.findByText(/your application is under review/i),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it("does not call /locations, /stock, or /stock/movements for a SUSPENDED/REJECTED business", async () => {
    syncRealSessionToTempBridge({
      role: "BUSINESS_ADMIN",
      realRole: "BUSINESS_ADMIN",
      realRoles: ["BUSINESS_ADMIN"],
      business: {
        id: "biz-suspended",
        name: "Suspended Co",
        status: "SUSPENDED",
      },
    });

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderWithProviders(
      <StockProvider>
        <PendingApprovalView />
      </StockProvider>,
    );

    expect(
      await screen.findByText(/your application is under review/i),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it("fetches /locations, /stock, and /stock/movements for an ACTIVE business", async () => {
    syncRealSessionToTempBridge({
      role: "BUSINESS_ADMIN",
      realRole: "BUSINESS_ADMIN",
      realRoles: ["BUSINESS_ADMIN"],
      business: {
        id: "biz-active",
        name: "Active Co",
        status: "ACTIVE",
      },
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ items: [], page: 1, pageSize: 500, total: 0 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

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
