import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api/client";
import {
  canSwitchActiveRole,
  formatRolesLabel,
  getAllowedActiveRoles,
  getUserRoles,
  hasBothStaffRoles,
  resolveActiveRole,
} from "@/lib/permissions";
import { addStaffSchema } from "@/lib/validations/staff";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";

describe("active role validation and branch fallback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("allows BUSINESS_ADMIN to act as Owner, Storekeeper, or Sales Rep, and falls back on invalid/SUPER_ADMIN", () => {
    expect(canSwitchActiveRole("BUSINESS_ADMIN")).toBe(true);
    expect(canSwitchActiveRole("STOREKEEPER")).toBe(false);
    expect(canSwitchActiveRole("SALES_REP")).toBe(false);
    expect(canSwitchActiveRole("SUPER_ADMIN")).toBe(false);

    expect(resolveActiveRole("BUSINESS_ADMIN", "BUSINESS_ADMIN")).toBe("BUSINESS_ADMIN");
    expect(resolveActiveRole("BUSINESS_ADMIN", "STOREKEEPER")).toBe("STOREKEEPER");
    expect(resolveActiveRole("BUSINESS_ADMIN", "SALES_REP")).toBe("SALES_REP");
    expect(resolveActiveRole("BUSINESS_ADMIN", "SUPER_ADMIN")).toBe("BUSINESS_ADMIN");
    expect(resolveActiveRole("BUSINESS_ADMIN", "UNKNOWN")).toBe("BUSINESS_ADMIN");
    expect(resolveActiveRole("BUSINESS_ADMIN", null)).toBe("BUSINESS_ADMIN");
  });

  it("restricts STOREKEEPER, SALES_REP, and SUPER_ADMIN to their own real role", () => {
    expect(resolveActiveRole("STOREKEEPER", "BUSINESS_ADMIN")).toBe("STOREKEEPER");
    expect(resolveActiveRole("STOREKEEPER", "SALES_REP")).toBe("STOREKEEPER");
    expect(resolveActiveRole("STOREKEEPER", "STOREKEEPER")).toBe("STOREKEEPER");

    expect(resolveActiveRole("SALES_REP", "BUSINESS_ADMIN")).toBe("SALES_REP");
    expect(resolveActiveRole("SALES_REP", "STOREKEEPER")).toBe("SALES_REP");

    expect(resolveActiveRole("SUPER_ADMIN", "BUSINESS_ADMIN")).toBe("SUPER_ADMIN");
    expect(resolveActiveRole("SUPER_ADMIN", "STOREKEEPER")).toBe("SUPER_ADMIN");
  });

  it("validates allowed active roles for dual-role staff, converts legacy records, and enforces at least one role", async () => {
    expect(getUserRoles({ role: "STOREKEEPER" })).toEqual(["STOREKEEPER"]);
    expect(
      getUserRoles({ role: "STOREKEEPER", roles: ["STOREKEEPER", "SALES_REP"] }),
    ).toEqual(["STOREKEEPER", "SALES_REP"]);

    expect(
      getAllowedActiveRoles("STOREKEEPER", ["STOREKEEPER", "SALES_REP"]),
    ).toEqual(["STOREKEEPER", "SALES_REP"]);
    expect(
      hasBothStaffRoles("STOREKEEPER", ["STOREKEEPER", "SALES_REP"]),
    ).toBe(true);
    expect(hasBothStaffRoles("STOREKEEPER", ["STOREKEEPER"])).toBe(false);
    expect(
      hasBothStaffRoles("BUSINESS_ADMIN", ["STOREKEEPER", "SALES_REP"]),
    ).toBe(false);

    expect(
      resolveActiveRole("STOREKEEPER", "SALES_REP", ["STOREKEEPER", "SALES_REP"]),
    ).toBe("SALES_REP");
    expect(
      resolveActiveRole("STOREKEEPER", "BUSINESS_ADMIN", [
        "STOREKEEPER",
        "SALES_REP",
      ]),
    ).toBe("STOREKEEPER");
    expect(resolveActiveRole("STOREKEEPER", "SALES_REP", ["STOREKEEPER"])).toBe(
      "STOREKEEPER",
    );
    expect(formatRolesLabel(["STOREKEEPER", "SALES_REP"])).toBe(
      "Storekeeper and Sales Representative",
    );

    const emptyRoles = addStaffSchema.safeParse({
      fullName: "Abebe",
      email: "abebe@warka.test",
      roles: [],
    });
    expect(emptyRoles.success).toBe(false);

    const state = createFakeApiState();
    installFakeApi(state);
    const created = await apiClient.post<{ user: { id: string } }>("/users", {
      name: "Dual Staff",
      email: "dual@warka.test",
      roles: ["STOREKEEPER", "SALES_REP"],
    });
    await expect(
      apiClient.patch(`/users/${created.user.id}`, { roles: [] }),
    ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  });
});
