import { describe, expect, it } from "vitest";
import {
  buildCsvContent,
  formatCsvDateTime,
  formatCsvMoney,
} from "@/components/reports/csv";

describe("CSV helper", () => {
  it("prepends UTF-8 BOM and escapes commas, quotes, and newlines", () => {
    const csv = buildCsvContent(
      ["Name", "Notes"],
      [
        ['Item, "Pro"', "Line 1\nLine 2"],
        ["Plain", null],
      ],
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.slice(1)).toBe(
      'Name,Notes\r\n"Item, ""Pro""","Line 1\nLine 2"\r\nPlain,',
    );
  });

  it("formats money as plain 2-decimal numbers without currency symbols", () => {
    expect(formatCsvMoney("1250.5")).toBe("1250.50");
    expect(formatCsvMoney(null)).toBe("0.00");
  });

  it("formats ISO timestamps in Africa/Addis_Ababa", () => {
    expect(formatCsvDateTime("2026-12-15T17:07:00.000Z")).toBe(
      "2026-12-15 20:07",
    );
    expect(formatCsvDateTime("invalid")).toBe("");
  });

  it("neutralizes formula prefixes while keeping real negative numbers as numbers", () => {
    const csv = buildCsvContent(
      ["Text", "Formula", "Negative"],
      [
        ["=SUM(A1)", "+1+1", -42.5],
        ["@cmd", "\tindented", "-100.00"],
      ],
    );

    expect(csv.slice(1)).toBe(
      "Text,Formula,Negative\r\n'=SUM(A1),'+1+1,-42.5\r\n'@cmd,'\tindented,-100.00",
    );
  });
});
