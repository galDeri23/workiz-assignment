/** Amounts are integer cents end to end (DECISIONS A3). */
export type Cents = number;

/** Largest single payment: $100,000.00. */
export const MAX_AMOUNT_CENTS: Cents = 100_000_00;

export function formatCents(cents: Cents, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

export type AmountParseResult = { ok: true; cents: Cents } | { ok: false; error: string };

/**
 * Parses user input such as "12", "12.5", "$1,234.56" into integer cents.
 * Uses string arithmetic, never floats, so "0.29" is exactly 29 cents.
 */
export function parseAmount(input: string): AmountParseResult {
  const cleaned = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (cleaned === '') return { ok: false, error: 'Enter an amount' };
  const match = /^(\d+)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) return { ok: false, error: 'Enter a valid amount' };
  const whole = match[1] ?? '0';
  const fraction = match[2] ?? '';
  if (fraction.length > 2) return { ok: false, error: 'Use at most 2 decimal places' };
  if (whole.length > 9) return { ok: false, error: 'Amount is too large' };
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return validateAmountCents(cents);
}

export function validateAmountCents(cents: number): AmountParseResult {
  if (!Number.isSafeInteger(cents)) return { ok: false, error: 'Enter a valid amount' };
  if (cents <= 0) return { ok: false, error: 'Amount must be greater than $0' };
  if (cents > MAX_AMOUNT_CENTS) {
    return { ok: false, error: `Amount can't exceed ${formatCents(MAX_AMOUNT_CENTS)}` };
  }
  return { ok: true, cents };
}
