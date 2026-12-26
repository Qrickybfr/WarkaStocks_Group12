import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApprovalQueue } from "@/components/admin/ApprovalQueue";
import { BusinessesManagement } from "@/components/admin/BusinessesManagement";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Super Admin integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("approves a pending business in ApprovalQueue and allows suspending in BusinessesManagement with confirmation", async () => {
    const state = createFakeApiState({
      businesses: [
        {
          id: "biz-ethio",
          name: "Ethio Traders",
          status: "PENDING",
          phone: "+251911334455",
          address: "Piassa 10",
          ownerName: "Hanna Tesfaye",
          ownerEmail: "hanna@ethio.et",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
    });
    installFakeApi(state);

    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<ApprovalQueue />);

    expect(await screen.findByText("Ethio Traders")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /review ethio traders/i }),
    );
    await user.click(
      await screen.findByRole("button", { name: /approve application/i }),
    );
    await user.click(
      await screen.findByRole("button", { name: /confirm approve/i }),
    );

    await waitFor(() => {
      expect(state.businesses[0]?.status).toBe("ACTIVE");
    });
    unmount();

    // BusinessesManagement lists active & suspended businesses with confirmed Suspend/Reactivate
    renderWithProviders(<BusinessesManagement />);
    expect(await screen.findByText("Ethio Traders")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^suspend$/i }));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      /suspend business account/i,
    );
    await user.click(screen.getByRole("button", { name: /suspend business/i }));
    expect(await screen.findByText("Suspended")).toBeInTheDocument();
    expect(state.businesses[0]?.status).toBe("SUSPENDED");
  });
});
