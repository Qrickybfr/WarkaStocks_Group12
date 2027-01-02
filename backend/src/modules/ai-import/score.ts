export interface ExpectedRow {
  name: string;
  quantity: number;
  unit?: string;
  costPrice?: string | null;
  sellingPrice?: string | null;
}

export interface PhotoScore {
  correct: number;
  /** Rows on the paper plus rows that were made up. */
  total: number;
  problems: string[];
}

const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Compares the rows read from a photo with what is on the paper. A row is
 * correct when its name, quantity and every other field given in the expected
 * file match. Missed rows and made-up rows both count as wrong.
 */
export function scoreRows(
  expected: ExpectedRow[],
  actual: Array<Omit<ExpectedRow, 'quantity'> & { quantity: number | null }>
): PhotoScore {
  const left = [...actual];
  const problems: string[] = [];
  let correct = 0;

  const isMatch = (want: ExpectedRow, got: (typeof left)[number]) =>
    want.quantity === got.quantity &&
    (want.unit === undefined || want.unit === got.unit) &&
    (want.costPrice === undefined || want.costPrice === got.costPrice) &&
    (want.sellingPrice === undefined || want.sellingPrice === got.sellingPrice);

  // Exact rows first, so a repeated name cannot take another line's answer.
  const unmatched = expected.filter((want) => {
    const index = left.findIndex(
      (got) => normalize(got.name) === normalize(want.name) && isMatch(want, got)
    );
    if (index === -1) return true;
    left.splice(index, 1);
    correct += 1;
    return false;
  });
  for (const want of unmatched) {
    const index = left.findIndex((got) => normalize(got.name) === normalize(want.name));
    if (index === -1) {
      problems.push(`missed "${want.name}"`);
    } else {
      const [got] = left.splice(index, 1);
      problems.push(`wrong details for "${want.name}": read quantity ${got.quantity ?? 'none'}`);
    }
  }
  for (const got of left) problems.push(`made up "${got.name}"`);
  return { correct, total: expected.length + left.length, problems };
}
