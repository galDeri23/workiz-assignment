/** Trims and collapses repeated whitespace. */
export function normalizeName(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

/** Customer names: any script's letters, plus space, apostrophe, hyphen and period. */
const CUSTOMER_NAME = /^\p{L}[\p{L}\p{M} '.-]*$/u;

/** Cardholder names are embossed in Latin letters only. */
const CARDHOLDER_NAME = /^[A-Za-z][A-Za-z '.-]*$/;

export const CUSTOMER_NAME_MIN = 2;
export const CUSTOMER_NAME_MAX = 60;
/** Embossing limit on payment cards. */
export const CARDHOLDER_NAME_MAX = 26;

export function isValidCustomerName(input: string): boolean {
  const n = normalizeName(input);
  return n.length >= CUSTOMER_NAME_MIN && n.length <= CUSTOMER_NAME_MAX && CUSTOMER_NAME.test(n);
}

export function isValidCardholderName(input: string): boolean {
  const n = normalizeName(input);
  return n.length >= 2 && n.length <= CARDHOLDER_NAME_MAX && CARDHOLDER_NAME.test(n);
}
