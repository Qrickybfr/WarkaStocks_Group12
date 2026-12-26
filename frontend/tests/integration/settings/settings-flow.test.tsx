import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StaffManagement } from "@/components/settings/StaffManagement";
import { InventorySettings } from "@/components/settings/InventorySettings";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

describe("Settings integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("creates staff, displays 8-digit temporary password once with copy, and resets password", async () => {
    const state = createFakeApiState();
    installFakeApi(state);
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue(undefined);
    renderWithProviders(<StaffManagement />);

    await user.click(
      await screen.findByRole("button", { name: /add team member/i }),
    );
    await user.type(screen.getByLabelText(/full name/i), "Meron Tadesse");
    await user.type(
      screen.getByRole("textbox", { name: /^email/i }),
      "meron@warka.test",
    );
    await user.click(screen.getByRole("radio", { name: /^storekeeper$/i }));
    await user.click(screen.getByRole("button", { name: /^done$/i }));

    expect(
      (await screen.findAllByText(/temporary password/i)).length,
    ).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /copy/i }));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^\d{8}$/));

    await user.click(screen.getByRole("button", { name: /^close$/i }));
    await waitFor(() =>
      expect(screen.queryByText(/temporary password/i)).not.toBeInTheDocument(),
    );
    expect(screen.getAllByText("Meron Tadesse").length).toBeGreaterThan(0);

    // Reset password opens confirm dialog then shows new temporary password
    await user.click(
      screen.getAllByRole("button", { name: /reset password/i })[0],
    );
    expect(
      await screen.findByText(/their current password will stop working immediately/i),
    ).toBeInTheDocument();
    const resetBtns = screen.getAllByRole("button", { name: /^reset password$/i });
    await user.click(resetBtns[resetBtns.length - 1]);
    expect(
      (await screen.findAllByText(/temporary password/i)).length,
    ).toBeGreaterThan(0);
  });

  it("saves stock defaults in InventorySettings", async () => {
    const state = createFakeApiState();
    installFakeApi(state);
    const user = userEvent.setup();

    renderWithProviders(<InventorySettings />);

    const reorderInput = await screen.findByLabelText(/default low-stock level/i);
    await user.clear(reorderInput);
    await user.type(reorderInput, "12");
    await user.click(screen.getAllByRole("button", { name: /^save$/i })[0]);

    expect(
      await screen.findByText(/defaults for new products saved/i),
    ).toBeInTheDocument();
  });
});
