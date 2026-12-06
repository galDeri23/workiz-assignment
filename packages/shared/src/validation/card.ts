import { isDigits, stripSeparators } from './digits';

export const CARD_BRANDS = ['visa', 'mastercard', 'amex', 'discover'] as const;
export type CardBrand = (typeof CARD_BRANDS)[number];

export const CARD_BRAND_LABELS: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  discover: 'Discover',
};

/** Valid PAN lengths per brand. */
const BRAND_LENGTHS: Record<CardBrand, readonly number[]> = {
  visa: [13, 16, 19],
  mastercard: [16],
  amex: [15],
  discover: [16, 17, 18, 19],
};

/** Luhn (mod 10) checksum over a digits-only string. */
export function luhnCheck(digits: string): boolean {
  if (!isDigits(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/**
 * Detects the brand from the IIN prefix. Works on partial input too,
 * so the UI can show the brand while the user is still typing.
 */
export function detectCardBrand(input: string): CardBrand | null {
  const n = stripSeparators(input);
  if (!isDigits(n)) return null;
  if (n.startsWith('4')) return 'visa';
  if (/^3[47]/.test(n)) return 'amex';
  const two = Number(n.slice(0, 2));
  const three = Number(n.slice(0, 3));
  const four = Number(n.slice(0, 4));
  if (n.length >= 2 && two >= 51 && two <= 55) return 'mastercard';
  if (n.length >= 4 && four >= 2221 && four <= 2720) return 'mastercard';
  if (n.startsWith('6011') || n.startsWith('65')) return 'discover';
  if (n.length >= 3 && three >= 644 && three <= 649) return 'discover';
  return null;
}

export type CardNumberError = 'empty' | 'not_digits' | 'unsupported_brand' | 'length' | 'checksum';

export const CARD_NUMBER_ERRORS: Record<CardNumberError, string> = {
  empty: 'Enter the card number',
  not_digits: 'Card number can only contain digits',
  unsupported_brand: 'We accept Visa, Mastercard, American Express and Discover',
  length: 'Card number is the wrong length',
  checksum: 'Card number is not valid',
};

export function checkCardNumber(input: string): CardNumberError | null {
  const n = stripSeparators(input);
  if (n === '') return 'empty';
  if (!isDigits(n)) return 'not_digits';
  const brand = detectCardBrand(n);
  if (!brand) return 'unsupported_brand';
  if (!BRAND_LENGTHS[brand].includes(n.length)) return 'length';
  if (!luhnCheck(n)) return 'checksum';
  return null;
}

export function cvvLength(brand: CardBrand | null): 3 | 4 {
  return brand === 'amex' ? 4 : 3;
}

export function isValidCvv(cvv: string, brand: CardBrand | null): boolean {
  return isDigits(cvv) && cvv.length === cvvLength(brand);
}

export function cardLast4(cardNumber: string): string {
  return stripSeparators(cardNumber).slice(-4);
}

/** "4242424242424242" → "4242 4242 4242 4242"; Amex uses 4-6-5 grouping. */
export function formatCardNumber(input: string): string {
  const n = stripSeparators(input).replace(/\D/g, '');
  const groups = detectCardBrand(n) === 'amex' ? [4, 6, 5] : [4, 4, 4, 4, 3];
  const parts: string[] = [];
  let i = 0;
  for (const size of groups) {
    if (i >= n.length) break;
    parts.push(n.slice(i, i + size));
    i += size;
  }
  return parts.join(' ');
}

export interface Expiry {
  month: number;
  /** Full year, e.g. 2028. */
  year: number;
}

/** Parses "MM/YY" (also "MMYY", "MM / YY"). Does not check dates; see checkExpiry. */
export function parseExpiry(input: string): Expiry | null {
  const match = /^(\d{2})\s*\/?\s*(\d{2})$/.exec(input.trim());
  if (!match) return null;
  const month = Number(match[1]);
  if (month < 1 || month > 12) return null;
  return { month, year: 2000 + Number(match[2]) };
}

export const MAX_EXPIRY_YEARS_AHEAD = 20;

export type ExpiryError = 'empty' | 'format' | 'expired' | 'too_far';

export const EXPIRY_ERRORS: Record<ExpiryError, string> = {
  empty: 'Enter the expiry date',
  format: 'Use MM/YY',
  expired: 'This card has expired',
  too_far: 'Expiry date is too far in the future',
};

/** A card is valid through the last day of its expiry month. */
export function checkExpiry(input: string, now: Date = new Date()): ExpiryError | null {
  if (input.trim() === '') return 'empty';
  const exp = parseExpiry(input);
  if (!exp) return 'format';
  const current = now.getFullYear() * 12 + now.getMonth();
  const expiry = exp.year * 12 + (exp.month - 1);
  if (expiry < current) return 'expired';
  if (expiry > current + MAX_EXPIRY_YEARS_AHEAD * 12) return 'too_far';
  return null;
}
