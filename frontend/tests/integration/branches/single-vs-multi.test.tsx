import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StockPage } from "@/components/stock/StockPage";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Single vs Multi branch UI visibility", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("hides branch filter and Transfer button in single-branch mode and reveals them in multi-branch mode", async () => {
    const state = createFakeApiState();
    installFakeApi(state);

    const { unmount } = renderWithProviders(<StockPage role="STOREKEEPER" />, {
      withStockProvider: true,
    });

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /stock/i })).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("combobox", { name: /filter by branch/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /^transfer$/i }),
    ).not.toBeInTheDocument();
    unmount();

    // Add second branch -> switches to multi-branch mode
    state.locations.push({
      id: "loc-adama",
      name: "Adama Depot",
      type: "DEPOT",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });

    renderWithProviders(<StockPage role="STOREKEEPER" />, {
      withStockProvider: true,
    });

    expect(
      await screen.findByRole("combobox", { name: /filter by branch/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /^transfer$/i }),
    ).toBeInTheDocument();
  });
});
