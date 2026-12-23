import { describe, expect, it, vi } from "vitest";
import {
  STAFF_PASSWORD_POLICY,
  generateTemporaryStaffPassword,
  hashStaffPassword,
  verifyStoredPassword,
} from "@/lib/temp-store/password";

describe("staff password generator", () => {
  it("generates 8-digit numeric passwords using crypto.getRandomValues", async () => {
    const spy = vi.spyOn(crypto, "getRandomValues");
    for (let i = 0; i < 30; i++) {
      const { plain, hash } = await generateTemporaryStaffPassword();
      expect(plain).toHaveLength(STAFF_PASSWORD_POLICY.length);
      expect(/^\d{8}$/.test(plain)).toBe(true);
      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    }
    expect(spy).toHaveBeenCalled();
  });

  it("produces a new password different from the previous password hash on reset", async () => {
    const first = await generateTemporaryStaffPassword();
    const second = await generateTemporaryStaffPassword(first.hash);
    expect(second.plain).not.toBe(first.plain);
    expect(second.hash).not.toBe(first.hash);
  });

  it("verifies hashed passwords accurately", async () => {
    const hash = await hashStaffPassword("48219307");
    await expect(verifyStoredPassword("48219307", hash)).resolves.toBe(true);
    await expect(verifyStoredPassword("00000000", hash)).resolves.toBe(false);
  });
});

