import { describe, expect, it } from 'vitest';
import { formatCents, MAX_AMOUNT_CENTS, parseAmount, validateAmountCents } from './money';

describe('formatCents', () => {
  it('formats integer cents as dollars', () => {
    expect(formatCents(123456)).toBe('$1,234.56');
    expect(formatCents(5)).toBe('$0.05');
  });
});

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['0.29', 29], // 0.29 * 100 is 28.999… in floating point
    ['1,234.56', 123456],
    ['$99.99', 9999],
    [' 7. ', 700],
    ['100000', MAX_AMOUNT_CENTS],
  ])('parses %j as %i cents', (input, cents) => {
    expect(parseAmount(input)).toEqual({ ok: true, cents });
  });

  it.each([
    ['', 'Enter an amount'],
    ['abc', 'Enter a valid amount'],
    ['-5', 'Enter a valid amount'],
    ['1.2.3', 'Enter a valid amount'],
    ['1.234', 'Use at most 2 decimal places'],
    ['0', 'Amount must be greater than $0'],
    ['0.00', 'Amount must be greater than $0'],
    ['100000.01', "Amount can't exceed $100,000.00"],
    ['9999999999', 'Amount is too large'],
  ])('rejects %j', (input, error) => {
    expect(parseAmount(input)).toEqual({ ok: false, error });
  });
});

describe('validateAmountCents', () => {
  it('rejects non-integers', () => {
    expect(validateAmountCents(12.5).ok).toBe(false);
    expect(validateAmountCents(Number.NaN).ok).toBe(false);
  });
});
