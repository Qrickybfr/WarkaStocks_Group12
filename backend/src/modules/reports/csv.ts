// FRONTEND: Do NOT strip the leading UTF-8 BOM (\uFEFF) when saving a CSV blob —
// Excel requires it to display Amharic text correctly. Leading `'` on cells that
// begin with =, +, -, @, tab, or CR is intentional formula-injection protection.
export const UTF8_BOM = '\uFEFF';
export const CSV_LINE_ENDING = '\r\n';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const NEEDS_QUOTING_RE = /[",\r\n]/;
const ADDIS_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * Escapes a single CSV cell value per RFC 4180 and neutralises spreadsheet
 * formula injection by prefixing values starting with =, +, -, @, tab, or CR
 * with a single quote.
 */
export function escapeCsv(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const safe = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  if (NEEDS_QUOTING_RE.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Serialises a single row of values as an RFC 4180 CRLF-terminated CSV line.
 */
export function toCsvRow(values: readonly unknown[]): string {
  return values.map(escapeCsv).join(',') + CSV_LINE_ENDING;
}

/**
 * Serialises headers and rows into a complete UTF-8 CSV document prefixed with
 * a UTF-8 BOM so Excel opens non-ASCII text (e.g. Amharic) correctly.
 */
export function toCsv(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[]
): string {
  const lines = [toCsvRow(headers)];
  for (const row of rows) {
    lines.push(toCsvRow(row));
  }
  return UTF8_BOM + lines.join('');
}

/**
 * Formats an attachment filename using the current Addis Ababa (UTC+3) date,
 * e.g. `sales-2026-12-20.csv`.
 */
export function formatCsvFilename(prefix: string, now: Date = new Date()): string {
  const addisDate = new Date(now.getTime() + ADDIS_OFFSET_MS);
  const yyyy = addisDate.getUTCFullYear();
  const mm = String(addisDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(addisDate.getUTCDate()).padStart(2, '0');
  return `${prefix}-${yyyy}-${mm}-${dd}.csv`;
}
