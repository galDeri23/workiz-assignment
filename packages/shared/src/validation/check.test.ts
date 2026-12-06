import { describe, expect, it } from 'vitest';
import {
  abaChecksum,
  checkRoutingNumber,
  isValidAccountNumber,
  isValidCheckNumber,
  isValidRoutingPrefix,
} from './check';

// Real published routing numbers.
const VALID_ROUTING = [
  '021000021', // JPMorgan Chase, NY (prefix 02)
  '011000015', // Federal Reserve Bank of Boston (01)
  '061000052', // Bank of America, GA (06)
  '122105155', // Wells Fargo, AZ (12)
  '267084131', // thrift range (26)
  '322271627', // Chase, CA (32)
];

describe('abaChecksum', () => {
  it.each(VALID_ROUTING)('accepts %s', (r) => {
    expect(abaChecksum(r)).toBe(true);
  });
  it('rejects a changed digit', () => {
    expect(abaChecksum('021000022')).toBe(false);
  });
  it('rejects wrong lengths and non-digits', () => {
    expect(abaChecksum('02100002')).toBe(false);
    expect(abaChecksum('0210000211')).toBe(false);
    expect(abaChecksum('02100002a')).toBe(false);
  });
});

describe('isValidRoutingPrefix', () => {
  it.each(['00', '12', '21', '32', '61', '72', '80'])('accepts %s', (p) => {
    expect(isValidRoutingPrefix(`${p}0000000`)).toBe(true);
  });
  it.each(['13', '20', '33', '50', '60', '73', '79', '81', '99'])('rejects %s', (p) => {
    expect(isValidRoutingPrefix(`${p}0000000`)).toBe(false);
  });
});

describe('checkRoutingNumber', () => {
  it.each(VALID_ROUTING)('accepts %s', (r) => {
    expect(checkRoutingNumber(r)).toBeNull();
  });
  it('strips spaces', () => {
    expect(checkRoutingNumber('0210 0002 1')).toBeNull();
  });
  it.each([
    ['', 'empty'],
    ['12345678', 'format'],
    ['⑆021000021⑆', 'format'],
    ['000000000', 'prefix'], // passes the checksum, but is not a real number
    ['130000006', 'prefix'], // passes the checksum, prefix 13 is unused
    ['500000005', 'prefix'],
    ['021000022', 'checksum'],
  ])('%j → %s', (input, error) => {
    expect(checkRoutingNumber(input)).toBe(error);
  });
});

describe('isValidAccountNumber', () => {
  it('accepts 4–17 digits', () => {
    expect(isValidAccountNumber('1234')).toBe(true);
    expect(isValidAccountNumber('12345678901234567')).toBe(true);
    expect(isValidAccountNumber('1234 5678')).toBe(true);
  });
  it('rejects too short, too long and non-digits', () => {
    expect(isValidAccountNumber('123')).toBe(false);
    expect(isValidAccountNumber('123456789012345678')).toBe(false);
    expect(isValidAccountNumber('12a4')).toBe(false);
  });
});

describe('isValidCheckNumber', () => {
  it('accepts 1–10 digits', () => {
    expect(isValidCheckNumber('1')).toBe(true);
    expect(isValidCheckNumber('0001234')).toBe(true);
    expect(isValidCheckNumber('1234567890')).toBe(true);
  });
  it('rejects all zeros, too long and non-digits', () => {
    expect(isValidCheckNumber('0000')).toBe(false);
    expect(isValidCheckNumber('12345678901')).toBe(false);
    expect(isValidCheckNumber('')).toBe(false);
    expect(isValidCheckNumber('12a')).toBe(false);
  });
});
