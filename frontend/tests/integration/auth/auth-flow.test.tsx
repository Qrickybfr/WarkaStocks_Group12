import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { LoginForm } from "@/components/auth/LoginForm";
import { RoleSelection } from "@/components/auth/RoleSelection";
import { StepOwnerInfo } from "@/components/auth/StepOwnerInfo";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { mockRouter } from "../../setup";
import { renderWithProviders } from "../../helpers/render";

describe("Auth integration flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("offers only the roles on the account and opens the chosen one", async () => {
    const state = createFakeApiState();
    state.session!.user = {
      ...state.session!.user,
      role: "STOREKEEPER",
      roles: ["STOREKEEPER", "SALES_REP"],
    };
    state.session!.role = "STOREKEEPER";
    installFakeApi(state);
    const user = userEvent.setup();

    renderWithProviders(
      <RoleSelection roles={["STOREKEEPER", "SALES_REP"]} userName="Beka" />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
    await user.click(
      screen.getByRole("button", { name: /sales representative/i }),
    );
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/orders/new"),
    );
    expect(state.session?.role).toBe("SALES_REP");
  });

  it("keeps a newly registered owner on under-review until Super Admin approves", async () => {
    const state = createFakeApiState({
      session: null,
      businesses: [
        {
          id: "biz-mida",
          name: "Mida Mobile",
          status: "PENDING",
          phone: "+251911223344",
          address: "Bole Road",
          ownerName: "Lensa Beshada",
          ownerEmail: "lensa@midamobile.et",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      users: [
        {
          id: "u-lensa",
          businessId: "biz-mida",
          locationId: null,
          name: "Lensa Beshada",
          email: "lensa@midamobile.et",
          role: "BUSINESS_ADMIN",
          roles: ["BUSINESS_ADMIN"],
          isActive: true,
          mustChangePassword: false,
          password: "Password123!",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "lensa@midamobile.et");
    await user.type(screen.getByLabelText(/^password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/pending-approval"),
    );

    // Super Admin approves business
    state.businesses[0].status = "ACTIVE";

    mockRouter.push.mockClear();
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/dashboard"),
    );
  });

  it("signs every kind of account in from the same form", async () => {
    const state = createFakeApiState({ session: null });
    state.users.push({
      id: "u-dawit",
      businessId: "biz-1",
      locationId: "loc-main",
      name: "Dawit Store",
      email: "dawit@warka.test",
      role: "STOREKEEPER",
      roles: ["STOREKEEPER"],
      isActive: true,
      mustChangePassword: false,
      password: "Password123!",
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    installFakeApi(state);
    const user = userEvent.setup();

    for (const [email, home] of [
      ["dawit@warka.test", "/stock"],
      ["owner@warka.test", "/dashboard"],
    ]) {
      mockRouter.push.mockClear();
      const { unmount } = renderWithProviders(<LoginForm />);
      await user.type(screen.getByLabelText(/email address/i), email);
      await user.type(screen.getByLabelText(/^password/i), "Password123!");
      await user.click(screen.getByRole("button", { name: /sign in/i }));
      await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith(home));
      unmount();
    }
  });

  it("remembers the email only when asked", async () => {
    installFakeApi(createFakeApiState({ session: null }));
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "owner@warka.test");
    await user.type(screen.getByLabelText(/^password/i), "Password123!");
    await user.click(screen.getByLabelText(/remember my email/i));
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalled());
    unmount();

    renderWithProviders(<LoginForm />);
    expect(screen.getByLabelText(/email address/i)).toHaveValue("owner@warka.test");
    expect(screen.getByLabelText(/^password/i)).toHaveValue("");
    window.localStorage.clear();
  });

  it("redirects suspended business owner to suspended notice", async () => {
    const state = createFakeApiState({
      session: null,
      businesses: [
        {
          id: "biz-susp",
          name: "Suspended Co",
          status: "SUSPENDED",
          phone: "+251911998877",
          address: "Bole Road",
          ownerName: "Sara Alemu",
          ownerEmail: "sara@suspended.et",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
      users: [
        {
          id: "u-sara",
          businessId: "biz-susp",
          locationId: null,
          name: "Sara Alemu",
          email: "sara@suspended.et",
          role: "BUSINESS_ADMIN",
          roles: ["BUSINESS_ADMIN"],
          isActive: true,
          mustChangePassword: false,
          password: "Password123!",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ],
    });
    installFakeApi(state);

    const user = userEvent.setup();
    renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "sara@suspended.et");
    await user.type(screen.getByLabelText(/^password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith(
        "/pending-approval?status=suspended",
      ),
    );
  });

  it("submits forced password change to backend and requires sign-in with new password", async () => {
    const prevApiUrl = process.env.NEXT_PUBLIC_API_URL;
    process.env.NEXT_PUBLIC_API_URL = "/api/v1";
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "VALIDATION_FAILED",
              message: "Invalid email or temporary password",
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    try {
      const user = userEvent.setup();
      mockRouter.push.mockClear();
      renderWithProviders(<ChangePasswordForm />);

      expect(
        screen.getByText(
          /users who signed in with a temporary password must create a strong new password/i,
        ),
      ).toBeInTheDocument();

      await user.type(
        screen.getByLabelText(/account email/i),
        "test.staff@example.com",
      );
      await user.type(
        screen.getByLabelText(/current temporary password/i),
        "TempPass123!",
      );
      await user.type(
        screen.getByLabelText(/^new password$/i),
        "NewStrongPass123!",
      );
      await user.type(
        screen.getByLabelText(/confirm new password/i),
        "NewStrongPass123!",
      );

      await user.click(
        screen.getByRole("button", { name: /save new password/i }),
      );

      expect(
        await screen.findByText(/invalid email or temporary password/i),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/password updated successfully/i),
      ).not.toBeInTheDocument();

      await user.click(
        screen.getByRole("button", { name: /save new password/i }),
      );

      expect(
        await screen.findByText(/password updated successfully/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/redirecting to sign in/i),
      ).toBeInTheDocument();

      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/v1/auth/change-temp-password",
        expect.objectContaining({
          method: "POST",
          credentials: "include",
        }),
      );

      await waitFor(
        () =>
          expect(mockRouter.push).toHaveBeenCalledWith(
            "/login?reason=password_changed",
          ),
        { timeout: 2000 },
      );
    } finally {
      fetchSpy.mockRestore();
      if (prevApiUrl === undefined) {
        delete process.env.NEXT_PUBLIC_API_URL;
      } else {
        process.env.NEXT_PUBLIC_API_URL = prevApiUrl;
      }
    }
  });

  it("shows all password policy rules on business registration and rejects weak passwords", async () => {
    const onNext = vi.fn();
    const user = userEvent.setup();

    renderWithProviders(
      <StepOwnerInfo
        defaultValues={{
          firstName: "Elena",
          lastName: "Rostova",
          workEmail: "elena@policy.et",
          countryCode: "+251",
          phoneNumber: "911223344",
          password: "",
          corporateRole: "Managing Director / Founder",
          nationalId: "ID-123456",
        }}
        onNext={onNext}
      />,
    );

    expect(
      screen.getByText(/min 10 chars, uppercase, lowercase, number, and symbol/i),
    ).toBeInTheDocument();

    const pwInput = screen.getByLabelText(/^password/i);
    const submitBtn = screen.getByRole("button", {
      name: /continue to business/i,
    });

    const cases: Array<[string, RegExp]> = [
      ["Short1!a", /password must be at least 10 characters/i],
      ["alllowercase1!", /password must include at least one uppercase letter/i],
      ["ALLUPPERCASE1!", /password must include at least one lowercase letter/i],
      ["NoDigitsHere!!", /password must include at least one number/i],
      ["NoSymbolsHere1", /password must include at least one symbol/i],
    ];

    for (const [candidate, expectedMsg] of cases) {
      await user.clear(pwInput);
      await user.type(pwInput, candidate);
      await user.click(submitBtn);
      await waitFor(() => {
        const errEl = document.getElementById("password-error");
        expect(errEl).not.toBeNull();
        expect(errEl?.textContent).toMatch(expectedMsg);
      });
      expect(onNext).not.toHaveBeenCalled();
    }

    await user.clear(pwInput);
    await user.type(pwInput, "StrongPassword9#");
    await user.click(submitBtn);

    await waitFor(() => expect(onNext).toHaveBeenCalledTimes(1));
  });
});
