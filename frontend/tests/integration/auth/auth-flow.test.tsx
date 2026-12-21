import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LoginForm } from "@/components/auth/LoginForm";
import { RoleSelection } from "@/components/auth/RoleSelection";
import {
  getActiveTempSession,
  logoutTempAuth,
  registerTempBusiness,
} from "@/lib/temp-store/session-store";
import {
  createTempStaffUser,
  listTempApplications,
  updateTempBusinessApproval,
} from "@/lib/temp-store/store-api";
import { mockRouter, setMockSearchParams } from "../../setup";
import { renderWithProviders } from "../../helpers/render";
import { resetTempStore, seedActiveBusiness } from "../../helpers/temp-store";

describe("Auth integration flow", () => {
  it("renders role cards and Business Owner register link on role selection", () => {
    renderWithProviders(<RoleSelection />);
    expect(screen.getByText("Warka Stocks")).toBeInTheDocument();
    expect(screen.getByText("Business Owner")).toBeInTheDocument();
    expect(screen.getByText("Storekeeper")).toBeInTheDocument();
    expect(screen.getByText("Sales Representative")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /register your business/i }),
    ).toHaveAttribute("href", "/register-business");
  });

  it("keeps a newly registered owner on under-review until Super Admin approves", async () => {
    resetTempStore();
    const user = userEvent.setup();

    await registerTempBusiness({
      firstName: "Lensa",
      lastName: "Beshada",
      workEmail: "lensa@midamobile.et",
      countryCode: "+251",
      phoneNumber: "911223344",
      password: "Password123!",
      corporateRole: "Managing Director / Founder",
      nationalId: "1234567890",
      legalCompanyName: "Mida Mobile",
      companyWebsite: "",
      registeredAddress: "Bole Road",
      city: "Addis Ababa",
      country: "Ethiopia",
      tradeLicenseNumber: "",
      tradeLicenseExpiry: "",
      tradeLicenseFile: null,
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: "Lensa Beshada",
    });

    setMockSearchParams({ role: "BUSINESS_ADMIN" });
    renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "lensa@midamobile.et");
    await user.type(screen.getByLabelText(/^password/i), "Password123!");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/pending-approval"),
    );

    const apps = await listTempApplications();
    await updateTempBusinessApproval(apps[0].id, "APPROVED");

    mockRouter.push.mockClear();
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/dashboard"),
    );
  });

  it("allows staff to sign in only through their own role card, and rejects owner on staff cards", async () => {
    const { ownerPassword } = await seedActiveBusiness();
    const { temporaryPassword } = await createTempStaffUser({
      name: "Dawit Store",
      email: "dawit@warka.test",
      role: "STOREKEEPER",
      locationId: "loc-main",
    });
    await logoutTempAuth();

    const user = userEvent.setup();

    setMockSearchParams({ role: "SALES_REP" });
    const { unmount } = renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "dawit@warka.test");
    await user.type(screen.getByLabelText(/^password/i), temporaryPassword);
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(/role mismatch/i),
    ).toBeInTheDocument();
    unmount();

    setMockSearchParams({ role: "STOREKEEPER" });
    const { unmount: unmount2 } = renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "dawit@warka.test");
    await user.type(screen.getByLabelText(/^password/i), temporaryPassword);
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith("/stock"),
    );
    unmount2();

    await logoutTempAuth();
    mockRouter.push.mockClear();
    setMockSearchParams({ role: "SALES_REP" });
    renderWithProviders(<LoginForm />);
    await user.type(screen.getByLabelText(/email address/i), "owner@warka.test");
    await user.type(screen.getByLabelText(/^password/i), ownerPassword);
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(
      await screen.findByText(
        /this is a business owner account\. sign in with the business owner card, then use work as to open the storekeeper or sales pages\./i,
      ),
    ).toBeInTheDocument();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(getActiveTempSession()).toBeNull();
  });

  it("redirects suspended business owner to suspended notice", async () => {
    resetTempStore();
    await registerTempBusiness({
      firstName: "Sara",
      lastName: "Alemu",
      workEmail: "sara@suspended.et",
      countryCode: "+251",
      phoneNumber: "911998877",
      password: "Password123!",
      corporateRole: "Managing Director / Founder",
      nationalId: "5566778899",
      legalCompanyName: "Suspended Co",
      companyWebsite: "",
      registeredAddress: "Bole Road",
      city: "Addis Ababa",
      country: "Ethiopia",
      tradeLicenseNumber: "",
      tradeLicenseExpiry: "",
      tradeLicenseFile: null,
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: "Sara Alemu",
    });
    const apps = await listTempApplications();
    await updateTempBusinessApproval(apps[0].id, "SUSPENDED");
    await logoutTempAuth();

    const user = userEvent.setup();
    setMockSearchParams({ role: "BUSINESS_ADMIN" });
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
});
