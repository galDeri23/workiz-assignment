import { describe, expect, it } from 'vitest';
import {
  cardLast4,
  checkCardNumber,
  checkExpiry,
  cvvLength,
  detectCardBrand,
  formatCardNumber,
  isValidCvv,
  luhnCheck,
  parseExpiry,
} from './card';

// Public test numbers from card networks / processors.
const VALID = {
  visa: ['4242424242424242', '4111111111111111', '4222222222222'],
  mastercard: ['5555555555554444', '5105105105105100', '2223003122003222'],
  amex: ['378282246310005', '371449635398431'],
  discover: ['6011111111111117', '6011000990139424', '6445644564456445'],
} as const;

describe('luhnCheck', () => {
  it('accepts valid numbers', () => {
    for (const n of Object.values(VALID).flat()) expect(luhnCheck(n)).toBe(true);
  });
  it('rejects a single-digit typo', () => {
    expect(luhnCheck('4242424242424241')).toBe(false);
  });
  it('rejects non-digits', () => {
    expect(luhnCheck('4242-4242')).toBe(false);
  });
});

describe('detectCardBrand', () => {
  it.each(Object.entries(VALID).flatMap(([brand, nums]) => nums.map((n) => [n, brand])))(
    '%s → %s',
    (number, brand) => {
      expect(detectCardBrand(number)).toBe(brand);
    },
  );

  it('detects from partial input while typing', () => {
    expect(detectCardBrand('4')).toBe('visa');
    expect(detectCardBrand('37')).toBe('amex');
    expect(detectCardBrand('53')).toBe('mastercard');
    expect(detectCardBrand('2221')).toBe('mastercard');
    expect(detectCardBrand('644')).toBe('discover');
    expect(detectCardBrand('4242 42')).toBe('visa');
  });

  it('checks the Mastercard 2-series and Discover range edges', () => {
    expect(detectCardBrand('2220')).toBeNull();
    expect(detectCardBrand('2720')).toBe('mastercard');
    expect(detectCardBrand('2721')).toBeNull();
    expect(detectCardBrand('50')).toBeNull();
    expect(detectCardBrand('56')).toBeNull();
    expect(detectCardBrand('643')).toBeNull();
    expect(detectCardBrand('649')).toBe('discover');
    expect(detectCardBrand('650')).toBe('discover');
  });

  it('returns null for unsupported or empty input', () => {
    expect(detectCardBrand('')).toBeNull();
    expect(detectCardBrand('3530111333300000')).toBeNull(); // JCB
    expect(detectCardBrand('abc')).toBeNull();
  });
});

describe('checkCardNumber', () => {
  it('accepts valid numbers with spaces or dashes', () => {
    expect(checkCardNumber('4242 4242 4242 4242')).toBeNull();
    expect(checkCardNumber('3782-822463-10005')).toBeNull();
  });

  it.each([
    ['', 'empty'],
    ['4242x42424242424', 'not_digits'],
    ['9999999999999995', 'unsupported_brand'],
    ['424242424242424', 'length'], // 15-digit Visa
    ['37828224631000', 'length'], // 14-digit Amex
    ['4242424242424241', 'checksum'],
  ])('%j → %s', (input, error) => {
    expect(checkCardNumber(input)).toBe(error);
  });
});

describe('CVV', () => {
  it('needs 4 digits for Amex and 3 otherwise', () => {
    expect(cvvLength('amex')).toBe(4);
    expect(cvvLength('visa')).toBe(3);
    expect(cvvLength(null)).toBe(3);
    expect(isValidCvv('1234', 'amex')).toBe(true);
    expect(isValidCvv('123', 'amex')).toBe(false);
    expect(isValidCvv('123', 'visa')).toBe(true);
    expect(isValidCvv('1234', 'visa')).toBe(false);
    expect(isValidCvv('12a', 'visa')).toBe(false);
  });
});

describe('parseExpiry', () => {
  it('accepts MM/YY variants', () => {
    expect(parseExpiry('08/29')).toEqual({ month: 8, year: 2029 });
    expect(parseExpiry('0829')).toEqual({ month: 8, year: 2029 });
    expect(parseExpiry('08 / 29')).toEqual({ month: 8, year: 2029 });
  });
  it('rejects bad months and formats', () => {
    expect(parseExpiry('00/29')).toBeNull();
    expect(parseExpiry('13/29')).toBeNull();
    expect(parseExpiry('8/29')).toBeNull();
    expect(parseExpiry('08/2029')).toBeNull();
  });
});

describe('checkExpiry', () => {
  const now = new Date(2026, 11, 6); // 6 Dec 2026

  it('treats the current month as still valid', () => {
    expect(checkExpiry('12/26', now)).toBeNull();
  });
  it('rejects last month', () => {
    expect(checkExpiry('11/26', now)).toBe('expired');
  });
  it('allows up to 20 years ahead', () => {
    expect(checkExpiry('12/46', now)).toBeNull();
    expect(checkExpiry('01/47', now)).toBe('too_far');
  });
  it('reports empty and malformed input', () => {
    expect(checkExpiry(' ', now)).toBe('empty');
    expect(checkExpiry('13/27', now)).toBe('format');
  });
});

describe('formatting helpers', () => {
  it('groups 4-4-4-4, and 4-6-5 for Amex', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
    expect(formatCardNumber('42424')).toBe('4242 4');
    expect(formatCardNumber('4242424242424242123')).toBe('4242 4242 4242 4242 123');
  });
  it('takes the last 4 digits', () => {
    expect(cardLast4('4242 4242 4242 4242')).toBe('4242');
  });
});
