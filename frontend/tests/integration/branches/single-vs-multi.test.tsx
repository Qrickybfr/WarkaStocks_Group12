import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StockPage } from "@/components/stock/StockPage";
import { createTempLocation } from "@/lib/temp-store/store-api";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Single vs Multi branch UI visibility", () => {
  it("hides branch filter and Transfer button in single-branch mode and reveals them in multi-branch mode", async () => {
    await seedActiveBusiness();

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
    await createTempLocation({
      name: "Adama Depot",
      type: "DEPOT",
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

