import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatQuantity,
} from "@/lib/formatters";

describe("formatMoney", () => {
  it("formats decimal strings and numbers with ETB prefix, 2 decimals, and thousands separators", () => {
    expect(formatMoney("1250.5")).toBe("ETB 1,250.50");
    expect(formatMoney(1000000)).toBe("ETB 1,000,000.00");
    expect(formatMoney("0.00")).toBe("ETB 0.00");
    expect(formatMoney("-42.10")).toBe("ETB -42.10");
  });

  it("falls back to ETB 0.00 for empty or invalid values", () => {
    expect(formatMoney(null)).toBe("ETB 0.00");
    expect(formatMoney(undefined)).toBe("ETB 0.00");
    expect(formatMoney("")).toBe("ETB 0.00");
    expect(formatMoney("not-a-number")).toBe("ETB 0.00");
    expect(formatMoney(Number.NaN)).toBe("ETB 0.00");
  });
});

describe("formatDate and formatDateTime", () => {
  it("formats ISO timestamps in Africa/Addis_Ababa (UTC+3)", () => {
    // 2026-12-15T21:30:00Z is 2026-12-16 00:30 in Africa/Addis_Ababa
    expect(formatDate("2026-12-15T21:30:00.000Z")).toBe("16 Dec 2026");
    expect(formatDateTime("2026-12-15T17:07:00.000Z")).toBe(
      "15 Dec 2026, 20:07",
    );
  });

  it("returns '-' for missing or invalid dates", () => {
    expect(formatDate(null)).toBe("-");
    expect(formatDate(undefined)).toBe("-");
    expect(formatDate("")).toBe("-");
    expect(formatDate("invalid-date")).toBe("-");
    expect(formatDateTime("invalid-date")).toBe("-");
  });
});

describe("formatQuantity", () => {
  it("formats numbers with thousands separators and returns '-' for invalid values", () => {
    expect(formatQuantity(0)).toBe("0");
    expect(formatQuantity(3420)).toBe("3,420");
    expect(formatQuantity(null)).toBe("-");
    expect(formatQuantity(undefined)).toBe("-");
    expect(formatQuantity(Number.POSITIVE_INFINITY)).toBe("-");
  });
});

