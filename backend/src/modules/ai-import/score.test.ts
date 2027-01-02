import { describe, expect, it } from 'vitest';
import { scoreRows } from './score';

describe('scoreRows', () => {
  it('ignores case and spacing, and checks only the fields that are given', () => {
    const score = scoreRows(
      [{ name: 'USB-C  Cable', quantity: 40 }, { name: 'Charger', quantity: 3, costPrice: '150.00' }],
      [
        { name: 'usb-c cable', quantity: 40, costPrice: '90.00' },
        { name: 'Charger', quantity: 3, costPrice: '150.00' },
      ]
    );
    expect(score).toEqual({ correct: 2, total: 2, problems: [] });
  });

  it('counts missed, wrong and made-up rows as wrong', () => {
    const score = scoreRows(
      [{ name: 'A', quantity: 1 }, { name: 'B', quantity: 2 }, { name: 'C', quantity: 3 }],
      [{ name: 'A', quantity: 1 }, { name: 'B', quantity: null }, { name: 'X', quantity: 9 }]
    );
    expect(score.correct).toBe(1);
    expect(score.total).toBe(4);
    expect(score.problems).toHaveLength(3);
  });

  it('matches repeated names by their quantity', () => {
    const score = scoreRows(
      [{ name: 'A', quantity: 1 }, { name: 'A', quantity: 2 }],
      [{ name: 'A', quantity: 2 }, { name: 'A', quantity: 1 }]
    );
    expect(score.correct).toBe(2);
  });
});
