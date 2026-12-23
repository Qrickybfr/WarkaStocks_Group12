import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sidebar } from "@/components/layout/Sidebar";
import { PublicNavbar } from "@/components/public/PublicNavbar";
import { setMockPathname } from "../../setup";
import { renderWithProviders } from "../../helpers/render";
import { seedActiveBusiness } from "../../helpers/temp-store";

describe("Sidebar and PublicNavbar integration", () => {
  it("highlights Stock on /stock/adjust and hides Adjust from Storekeeper nav", async () => {
    await seedActiveBusiness({ extraBranchName: "Bole Depot" });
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
    await seedActiveBusiness();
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

