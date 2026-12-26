import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "@/components/layout/Sidebar";
import { PublicNavbar } from "@/components/public/PublicNavbar";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { setMockPathname } from "../../setup";
import { renderWithProviders } from "../../helpers/render";

describe("Sidebar and PublicNavbar integration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("highlights Stock on /stock/adjust and hides Adjust from Storekeeper nav", async () => {
    const state = createFakeApiState();
    state.locations.push({
      id: "loc-bole",
      name: "Bole Depot",
      type: "DEPOT",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    installFakeApi(state);
    setMockPathname("/stock/adjust");

    renderWithProviders(
      <Sidebar role="STOREKEEPER" userName="Kebron Tadesse" />,
    );

    const stockLink = await screen.findByRole("link", { name: /^stock$/i });
    expect(stockLink).toHaveAttribute("aria-current", "page");
    expect(
      screen.queryByRole("link", { name: /^adjust$/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Kebron Tadesse")).toBeInTheDocument();
  });

  it("hides Transfer from Storekeeper sidebar in single-branch mode", async () => {
    const state = createFakeApiState();
    installFakeApi(state);
    setMockPathname("/stock");

    renderWithProviders(<Sidebar role="STOREKEEPER" />);

    await waitFor(() =>
      expect(screen.getByRole("link", { name: /^stock$/i })).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("link", { name: /^transfer$/i }),
    ).not.toBeInTheDocument();
  });

  it("points landing navbar links to section anchors", () => {
    setMockPathname("/select-role");
    renderWithProviders(<PublicNavbar />);

    expect(screen.getByRole("link", { name: "Features" })).toHaveAttribute(
      "href",
      "/#features",
    );
    expect(screen.getByRole("link", { name: "How It Works" })).toHaveAttribute(
      "href",
      "/#how-it-works",
    );
    expect(screen.getByRole("link", { name: "About Us" })).toHaveAttribute(
      "href",
      "/#about",
    );
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute(
      "href",
      "/contact",
    );
  });
});
