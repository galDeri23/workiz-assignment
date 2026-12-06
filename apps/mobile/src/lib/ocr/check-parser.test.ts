import { checkRoutingNumber } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import { isCompleteCheck, parseCheckText } from './check-parser';

// Real routing numbers (valid ABA checksums).
const CHASE = '021000021';
const BOFA = '026009593';

const checkFront = (micr: string, printed = '1052') => [
  'JANE DOE',
  '123 MAIN ST\nSPRINGFIELD, IL 62701',
  printed,
  'DATE',
  'PAY TO THE\nORDER OF',
  'DOLLARS',
  'DEMO BANK',
  'MEMO',
  micr,
];

describe('fixtures', () => {
  it('uses valid routing numbers', () => {
    expect(checkRoutingNumber(CHASE)).toBeNull();
    expect(checkRoutingNumber(BOFA)).toBeNull();
  });
});

describe('parseCheckText', () => {
  it('reads a personal check with MICR symbols', () => {
    expect(parseCheckText(checkFront(`⑆${CHASE}⑆ 1234567890⑈ 1052`))).toEqual({
      routingNumber: CHASE,
      accountNumber: '1234567890',
      checkNumber: '1052',
    });
  });

  it('reads the symbols as OCR usually returns them', () => {
    expect(parseCheckText(checkFront(`|:${CHASE}|: 1234567890" 1052`))).toEqual({
      routingNumber: CHASE,
      accountNumber: '1234567890',
      checkNumber: '1052',
    });
  });

  it('accepts a transit symbol misread as a digit', () => {
    expect(parseCheckText(checkFront(`1${CHASE}1: 1234567890" 1052`)).routingNumber).toBe(CHASE);
  });

  it('fixes O read for zero', () => {
    expect(parseCheckText(checkFront(`:O21OOOO21: 12345678O" 1052`))).toEqual({
      routingNumber: CHASE,
      accountNumber: '123456780',
      checkNumber: '1052',
    });
  });

  it('reads a business check (check number first)', () => {
    expect(parseCheckText(checkFront(`⑈001052⑈ ⑆${BOFA}⑆ 4455667788⑈`))).toEqual({
      routingNumber: BOFA,
      accountNumber: '4455667788',
      checkNumber: '1052',
    });
  });

  it('uses the printed check number to tell the groups apart', () => {
    // Check number before the account on the MICR line.
    expect(parseCheckText(checkFront(`⑆${CHASE}⑆ 1052 1234567890⑈`))).toEqual({
      routingNumber: CHASE,
      accountNumber: '1234567890',
      checkNumber: '1052',
    });
  });

  it('falls back to the printed number when the MICR line has none', () => {
    expect(parseCheckText(checkFront(`⑆${CHASE}⑆ 1234567890⑈`)).checkNumber).toBe('1052');
  });

  it('finds the MICR line even when it is not the last block', () => {
    const blocks = [...checkFront(`⑆${CHASE}⑆ 1234567890⑈ 1052`), 'VOID AFTER 90 DAYS'];
    expect(isCompleteCheck(parseCheckText(blocks))).toBe(true);
  });

  it('rejects a routing number with a bad checksum', () => {
    const scan = parseCheckText(checkFront('⑆021000022⑆ 1234567890⑈ 1052'));
    expect(scan.routingNumber).toBeNull();
    expect(isCompleteCheck(scan)).toBe(false);
  });

  it('drops an account number that is too short', () => {
    expect(parseCheckText(checkFront(`⑆${CHASE}⑆ 123⑈`, 'MEMO')).accountNumber).toBeNull();
  });

  it('ignores 1–2 digit noise from misread symbols', () => {
    expect(parseCheckText(checkFront(`⑆${CHASE}⑆ 7 1234567890⑈ 1052`))).toEqual({
      routingNumber: CHASE,
      accountNumber: '1234567890',
      checkNumber: '1052',
    });
  });

  it('returns nothing for text without a MICR line', () => {
    expect(parseCheckText(['HELLO', 'WORLD'])).toEqual({
      routingNumber: null,
      accountNumber: null,
      checkNumber: null,
    });
    expect(parseCheckText([])).toEqual({
      routingNumber: null,
      accountNumber: null,
      checkNumber: null,
    });
  });
});

describe('isCompleteCheck', () => {
  it('needs every field', () => {
    expect(isCompleteCheck({ routingNumber: CHASE, accountNumber: '1234', checkNumber: '1' })).toBe(
      true,
    );
    expect(isCompleteCheck({ routingNumber: CHASE, accountNumber: null, checkNumber: '1' })).toBe(
      false,
    );
  });
});
