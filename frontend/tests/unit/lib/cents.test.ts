import { describe, expect, it } from "vitest";
import { fromCents, lineTotal, sum, toCents } from "@/components/orders/cents";

describe("cents helpers", () => {
  it("converts decimal strings to integer cents without floating-point drift", () => {
    expect(toCents("0.10")).toBe(10);
    expect(toCents("0.20")).toBe(20);
    expect(toCents("1250.99")).toBe(125099);
    expect(toCents("-5.05")).toBe(-505);
    expect(toCents("")).toBe(0);
    expect(toCents("invalid")).toBe(0);
  });

  it("formats integer cents back to 2-decimal strings", () => {
    expect(fromCents(30)).toBe("0.30");
    expect(fromCents(100000050)).toBe("1000000.50");
    expect(fromCents(-250)).toBe("-2.50");
  });

  it("computes line totals accurately without 0.1 + 0.2 rounding errors", () => {
    expect(lineTotal("0.10", 3)).toBe("0.30");
    expect(lineTotal("19.99", 7)).toBe("139.93");
    expect(lineTotal("50.00", -4)).toBe("0.00");
  });

  it("sums decimal string amounts including large values", () => {
    expect(sum(["0.10", "0.20"])).toBe("0.30");
    expect(sum(["2199994.80", "4200000.00"])).toBe("6399994.80");
    expect(sum([])).toBe("0.00");
  });
});

