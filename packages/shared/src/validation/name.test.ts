import { describe, expect, it } from 'vitest';
import { isValidCardholderName, isValidCustomerName, normalizeName } from './name';

describe('normalizeName', () => {
  it('trims and collapses spaces', () => {
    expect(normalizeName('  Jane   Doe ')).toBe('Jane Doe');
  });
});

describe('isValidCustomerName', () => {
  it.each(['Jo', "Mary-Jane O'Neil", 'J. R. Smith', 'גל דרעי', 'José Álvarez', 'A'.repeat(60)])(
    'accepts %j',
    (name) => {
      expect(isValidCustomerName(name)).toBe(true);
    },
  );
  it.each(['J', '', '   ', 'Jane2', 'Jane@Doe', '-Jane', 'A'.repeat(61)])('rejects %j', (name) => {
    expect(isValidCustomerName(name)).toBe(false);
  });
});

describe('isValidCardholderName', () => {
  it.each(['JANE DOE', "O'NEIL J", 'A'.repeat(26)])('accepts %j', (name) => {
    expect(isValidCardholderName(name)).toBe(true);
  });
  it.each(['J', 'José Álvarez', 'גל דרעי', 'A'.repeat(27), 'JANE 2'])('rejects %j', (name) => {
    expect(isValidCardholderName(name)).toBe(false);
  });
});
