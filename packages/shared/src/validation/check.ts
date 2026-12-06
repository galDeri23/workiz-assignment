import { isDigits, stripSeparators } from './digits';

/**
 * ABA routing number checksum:
 * 3(d1 + d4 + d7) + 7(d2 + d5 + d8) + (d3 + d6 + d9) ≡ 0 (mod 10)
 */
export function abaChecksum(routing: string): boolean {
  if (!/^\d{9}$/.test(routing)) return false;
  const d = [...routing].map(Number) as number[];
  const at = (i: number) => d[i] ?? 0;
  const sum = 3 * (at(0) + at(3) + at(6)) + 7 * (at(1) + at(4) + at(7)) + (at(2) + at(5) + at(8));
  return sum % 10 === 0;
}

/**
 * Valid first two digits: 00–12 (Federal Reserve districts), 21–32 (thrifts),
 * 61–72 (electronic), 80 (traveler's checks).
 */
export function isValidRoutingPrefix(routing: string): boolean {
  const p = Number(routing.slice(0, 2));
  return (p >= 0 && p <= 12) || (p >= 21 && p <= 32) || (p >= 61 && p <= 72) || p === 80;
}

export type RoutingNumberError = 'empty' | 'format' | 'prefix' | 'checksum';

export const ROUTING_NUMBER_ERRORS: Record<RoutingNumberError, string> = {
  empty: 'Routing number is missing',
  format: 'Routing number must be exactly 9 digits',
  prefix: 'Routing number is not valid',
  checksum: 'Routing number is not valid',
};

export function checkRoutingNumber(input: string): RoutingNumberError | null {
  const r = stripSeparators(input);
  if (r === '') return 'empty';
  if (!/^\d{9}$/.test(r)) return 'format';
  if (/^0+$/.test(r) || !isValidRoutingPrefix(r)) return 'prefix';
  if (!abaChecksum(r)) return 'checksum';
  return null;
}

export function isValidAccountNumber(input: string): boolean {
  const a = stripSeparators(input);
  return isDigits(a) && a.length >= 4 && a.length <= 17;
}

export function isValidCheckNumber(input: string): boolean {
  const c = stripSeparators(input);
  return isDigits(c) && c.length >= 1 && c.length <= 10 && !/^0+$/.test(c);
}
