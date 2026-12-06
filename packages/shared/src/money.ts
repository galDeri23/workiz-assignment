/** Amounts are integer cents end to end (DECISIONS A3). */
export type Cents = number;

export function formatCents(cents: Cents, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}
