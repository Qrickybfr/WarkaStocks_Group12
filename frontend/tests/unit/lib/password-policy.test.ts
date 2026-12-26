import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  passwordPolicySchema,
} from "@/lib/validations/auth";

describe("frontend passwordPolicySchema", () => {
  it("accepts a password meeting length, uppercase, lowercase, number, and symbol rules", () => {
    expect(passwordPolicySchema.safeParse("StrongPass1!").success).toBe(true);
  });

  it.each([
    ["Short1!a", "at least 10 characters"],
    ["alllowercase1!", "uppercase"],
    ["ALLUPPERCASE1!", "lowercase"],
    ["NoDigitsHere!!", "number"],
    ["NoSymbolsHere1", "symbol"],
  ])("rejects %s (%s)", (candidate, expectedText) => {
    const result = passwordPolicySchema.safeParse(candidate);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message.toLowerCase()).toContain(
        expectedText,
      );
    }
  });

  it("rejects mismatched confirmation in changePasswordSchema", () => {
    const result = changePasswordSchema.safeParse({
      email: "staff@warka.test",
      currentTempPassword: "TempPassword1!",
      newPassword: "StrongPassword1!",
      confirmPassword: "DifferentPassword1!",
    });
    expect(result.success).toBe(false);
  });
});
