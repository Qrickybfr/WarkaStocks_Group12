import { describe, expect, it } from "vitest";
import {
  ERROR_MESSAGES,
  getErrorMessage,
  isInsufficientStock,
} from "@/lib/errors";

describe("getErrorMessage", () => {
  it("maps every documented backend error code to its user-facing message", () => {
    for (const [code, expectedMessage] of Object.entries(ERROR_MESSAGES)) {
      expect(getErrorMessage({ error: { code, message: "raw" } })).toBe(
        expectedMessage,
      );
      expect(getErrorMessage({ code })).toBe(expectedMessage);
    }
  });

  it("falls back safely for unknown codes and non-error values", () => {
    const fallback = "Something went wrong. Please try again.";
    expect(getErrorMessage({ error: { code: "UNKNOWN_CODE" } })).toBe(fallback);
    expect(getErrorMessage(null)).toBe(fallback);
    expect(getErrorMessage(undefined)).toBe(fallback);
    expect(getErrorMessage("network crash")).toBe(fallback);
    expect(getErrorMessage(42)).toBe(fallback);
  });
});

describe("isInsufficientStock", () => {
  it("returns validated stock details for INSUFFICIENT_STOCK errors", () => {
    const details = [{ productId: "p-1", available: 2, requested: 5 }];
    expect(
      isInsufficientStock({
        error: {
          code: "INSUFFICIENT_STOCK",
          message: "Not enough",
          details: [...details, { bad: true }],
        },
      }),
    ).toEqual(details);
  });

  it("returns null for other error codes or non-object errors", () => {
    expect(
      isInsufficientStock({ error: { code: "DUPLICATE_SKU" } }),
    ).toBeNull();
    expect(isInsufficientStock(null)).toBeNull();
    expect(isInsufficientStock("oops")).toBeNull();
  });
});

