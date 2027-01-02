import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/auth/LoginForm";
import { RoleEntry } from "@/components/auth/RoleEntry";
import type { Role } from "@/types/platform";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";
import { mockRouter, setMockSearchParams } from "../../setup";

async function signIn(wanted: Role, roles: Role[]) {
  const state = createFakeApiState({ session: null });
  state.users.push({
    id: "u-1",
    businessId: "biz-1",
    locationId: null,
    name: "Beka",
    email: "beka@warka.test",
    role: roles[0],
    roles,
    isActive: true,
    mustChangePassword: false,
    password: "Password123!",
    createdAt: "2026-12-01T00:00:00.000Z",
  } as (typeof state.users)[number]);
  installFakeApi(state);
  setMockSearchParams({ role: wanted });
  const user = userEvent.setup();
  renderWithProviders(<LoginForm />);
  await user.type(screen.getByLabelText(/email address/i), "beka@warka.test");
  await user.type(screen.getByLabelText(/^password/i), "Password123!");
  await user.click(screen.getByRole("button", { name: /sign in/i }));
  return state;
}

describe("Role page before sign-in", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setMockSearchParams({});
  });

  it("links every role to sign-in and offers registration", () => {
    renderWithProviders(<RoleEntry />);
    const hrefs = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(hrefs).toEqual([
      "/",
      "/login?role=BUSINESS_ADMIN",
      "/login?role=STOREKEEPER",
      "/login?role=SALES_REP",
      "/register-business",
      "/login?role=SUPER_ADMIN",
    ]);
  });

  it("opens the chosen role when the account has it", async () => {
    const state = await signIn("SALES_REP", ["STOREKEEPER", "SALES_REP"]);
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/orders/new"));
    expect(state.session?.role).toBe("SALES_REP");
  });

  it("refuses an account that does not have the chosen role", async () => {
    mockRouter.push.mockClear();
    const state = await signIn("BUSINESS_ADMIN", ["STOREKEEPER"]);
    expect(
      await screen.findByText(/not a business owner account/i),
    ).toBeInTheDocument();
    expect(state.session).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});
