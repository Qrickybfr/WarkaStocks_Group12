import { describe, expect, it } from 'vitest';
import { UTF8_BOM, escapeCsv, formatCsvFilename, toCsv, toCsvRow } from './csv';
import { parseCsv } from './testing/parse-csv';

describe('reports/csv helpers', () => {
  it('escapes commas, quotes, line breaks, and preserves Amharic UTF-8', () => {
    expect(escapeCsv('plain')).toBe('plain');
    expect(escapeCsv(null)).toBe('');
    expect(escapeCsv(undefined)).toBe('');
    expect(escapeCsv('Boundary, "Coffee"\nቡና')).toBe('"Boundary, ""Coffee""\nቡና"');
  });

  it('neutralises spreadsheet formula injection prefixes (=, +, -, @, tab, CR)', () => {
    expect(escapeCsv('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsv('+1+2')).toBe("'+1+2");
    expect(escapeCsv('-5')).toBe("'-5");
    expect(escapeCsv('@cmd')).toBe("'@cmd");
    expect(escapeCsv('\tcmd')).toBe("'\tcmd");
    expect(escapeCsv('\rcmd')).toBe('"\'\rcmd"');
  });

  it('builds CRLF-terminated rows and BOM-prefixed documents that round-trip via parseCsv', () => {
    expect(toCsvRow(['a', 'b,c', 42])).toBe('a,"b,c",42\r\n');

    const doc = toCsv(
      ['sku', 'name', 'qty'],
      [
        ['SKU-1', 'Boundary, "Coffee"\nቡና', 5],
        ['SKU-2', '=Injection', 0],
      ]
    );
    expect(doc.startsWith(UTF8_BOM)).toBe(true);
    expect(parseCsv(doc)).toEqual([
      ['sku', 'name', 'qty'],
      ['SKU-1', 'Boundary, "Coffee"\nቡና', '5'],
      ['SKU-2', "'=Injection", '0'],
    ]);
  });

  it('formats attachment filename using the Addis Ababa (UTC+3) date', () => {
    // 2026-12-20T21:30:00Z is 2026-12-21T00:30:00+03:00 in Addis Ababa
    expect(formatCsvFilename('sales', new Date('2026-12-20T21:30:00.000Z'))).toBe(
      'sales-2026-12-21.csv'
    );
    // 2026-12-20T20:59:59Z is 2026-12-20T23:59:59+03:00 in Addis Ababa
    expect(formatCsvFilename('stock', new Date('2026-12-20T20:59:59.000Z'))).toBe(
      'stock-2026-12-20.csv'
    );
  });
});
