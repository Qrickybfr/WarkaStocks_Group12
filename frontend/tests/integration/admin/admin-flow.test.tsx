import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ApprovalQueue } from "@/components/admin/ApprovalQueue";
import { BusinessesManagement } from "@/components/admin/BusinessesManagement";
import { registerTempBusiness } from "@/lib/temp-store/session-store";
import { listTempBusinesses } from "@/lib/temp-store/store-api";
import { renderWithProviders } from "../../helpers/render";
import { resetTempStore } from "../../helpers/temp-store";

describe("Super Admin integration flow", () => {
  const prevMockAdmin = process.env.NEXT_PUBLIC_USE_MOCK_ADMIN;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_USE_MOCK_ADMIN = "true";
  });

  afterEach(() => {
    if (prevMockAdmin === undefined) {
      delete process.env.NEXT_PUBLIC_USE_MOCK_ADMIN;
    } else {
      process.env.NEXT_PUBLIC_USE_MOCK_ADMIN = prevMockAdmin;
    }
  });

  it("approves a pending business in ApprovalQueue and allows suspending in BusinessesManagement with confirmation", async () => {
    resetTempStore();
    await registerTempBusiness({
      firstName: "Hanna",
      lastName: "Tesfaye",
      workEmail: "hanna@ethio.et",
      countryCode: "+251",
      phoneNumber: "911334455",
      password: "Password123!",
      corporateRole: "Managing Director / Founder",
      nationalId: "9988776655",
      legalCompanyName: "Ethio Traders",
      companyWebsite: "",
      registeredAddress: "Piassa 10",
      city: "Addis Ababa",
      country: "Ethiopia",
      tradeLicenseNumber: "",
      tradeLicenseExpiry: "",
      tradeLicenseFile: null,
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: "Hanna Tesfaye",
    });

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

    await waitFor(async () => {
      const businesses = await listTempBusinesses();
      expect(businesses[0]?.status).toBe("ACTIVE");
    });
    unmount();

    // BusinessesManagement lists active & suspended businesses with confirmed Suspend/Reactivate
    renderWithProviders(<BusinessesManagement />);
    expect(await screen.findByText("Ethio Traders")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^suspend$/i }));
    expect(
      screen.getByRole("dialog"),
    ).toHaveTextContent(/suspend business account/i);
    await user.click(screen.getByRole("button", { name: /suspend business/i }));
    expect(await screen.findByText("Suspended")).toBeInTheDocument();
  });
});

