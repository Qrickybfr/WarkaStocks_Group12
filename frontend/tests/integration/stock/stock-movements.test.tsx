import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StockMovementsPage } from "@/components/stock/StockMovementsPage";
import { canAccess } from "@/lib/permissions";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Stock movements page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows who made each change and why, and searches by person", async () => {
    const state = createFakeApiState();
    const base = {
      productId: "prod-1",
      locationId: state.locations[0].id,
      createdAt: "2027-01-02T09:00:00.000Z",
    };
    state.movements.push(
      { ...base, id: "m-1", type: "DAMAGE", quantity: -2, note: "Fell down", userName: "Sara Keeper" },
      { ...base, id: "m-2", type: "RECEIPT", quantity: 10, note: "PO PO-000001", userName: "Abel Store" },
    );
    installFakeApi(state);
    renderWithProviders(<StockMovementsPage />);

    expect(await screen.findByText("Sara Keeper")).toBeInTheDocument();
    expect(screen.getByText("Fell down")).toBeInTheDocument();
    expect(screen.getByText("-2")).toBeInTheDocument();
    expect(screen.getByText("+10")).toBeInTheDocument();
    expect(screen.getByText("Order PO-000001")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/search/i), "abel");
    await waitFor(() =>
      expect(screen.queryByText("Sara Keeper")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Abel Store")).toBeInTheDocument();
  });

  it("is open to the owner and storekeeper only", () => {
    expect(canAccess("BUSINESS_ADMIN", "/stock/movements")).toBe(true);
    expect(canAccess("STOREKEEPER", "/stock/movements")).toBe(true);
    expect(canAccess("SALES_REP", "/stock/movements")).toBe(false);
  });
});
