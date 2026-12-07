import { checkRoutingNumber } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import {
  CHECK_READS_NEEDED,
  confirmedCheck,
  EMPTY_TALLY,
  isCompleteCheck,
  isValidRouting,
  looksLikeCheck,
  parseCheckText,
  tallyCheck,
} from './check-parser';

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

  it('returns a routing number with a bad checksum but never as complete', () => {
    const scan = parseCheckText(checkFront('⑆021000022⑆ 1234567890⑈ 1052'));
    expect(scan).toEqual({
      routingNumber: '021000022',
      accountNumber: '1234567890',
      checkNumber: '1052',
    });
    expect(isValidRouting(scan.routingNumber)).toBe(false);
    expect(isCompleteCheck(scan)).toBe(false);
  });

  it('reads digit lookalikes on the MICR line', () => {
    expect(parseCheckText(checkFront(`; O21OOOO2l : I234S67B9O" 1O52`, 'No. 1052'))).toEqual({
      routingNumber: CHASE,
      accountNumber: '1234567890',
      checkNumber: '1052',
    });
  });

  it('reads a MICR line that OCR split into two blocks', () => {
    expect(parseCheckText(checkFront(`: ${CHASE} :`).concat('000123456789'))).toEqual({
      routingNumber: CHASE,
      accountNumber: '000123456789',
      checkNumber: '1052',
    });
  });

  it('reads a business check whose check number is printed at the top', () => {
    expect(parseCheckText(checkFront(`PO006575079# ${BOFA} 5473119805`, '6575079'))).toEqual({
      routingNumber: BOFA,
      accountNumber: '5473119805',
      checkNumber: '6575079',
    });
  });

  it('skips the amount, the date and the bank fraction', () => {
    const blocks = [
      ...checkFront(`:${CHASE}: 1234567890" 1052`),
      '$1,100.00',
      '06/25/2022',
      '50-4/120',
    ];
    expect(isCompleteCheck(parseCheckText(blocks))).toBe(true);
  });

  it('drops an account number that is too short', () => {
    expect(parseCheckText(checkFront(`⑆${CHASE}⑆ 123⑈`, 'MEMO')).accountNumber).toBeNull();
  });

  it('ignores 1–2 digit noise from misread symbols', () => {
    expect(parseCheckText(checkFront(`⑆${CHASE}⑆ 7⑈ 1234567890⑈ 1052`))).toEqual({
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

describe('tallyCheck / confirmedCheck', () => {
  const read = (
    routingNumber: string | null,
    accountNumber: string | null,
    checkNumber: string | null,
  ) => ({
    routingNumber,
    accountNumber,
    checkNumber,
  });

  const tallyOf = (...reads: ReturnType<typeof read>[]) => reads.reduce(tallyCheck, EMPTY_TALLY);

  it('trusts a checksum-valid routing number after two reads', () => {
    const twice = tallyOf(read(CHASE, null, null), read(CHASE, null, null));
    expect(confirmedCheck(twice).routingNumber).toBe(CHASE);
  });

  it(`trusts other fields after ${CHECK_READS_NEEDED} reads`, () => {
    const same = read('021000022', '1234567890', '1052');
    const frames = Array.from({ length: CHECK_READS_NEEDED }, () => same);
    expect(confirmedCheck(tallyOf(...frames.slice(1)))).toEqual(read(null, null, null));
    expect(confirmedCheck(tallyOf(...frames))).toEqual(same);
  });

  it('waits while two values are close', () => {
    const a = read(null, '1234567890', null);
    const b = read(null, '1234567800', null);
    expect(confirmedCheck(tallyOf(a, a, a, a, b, b, b)).accountNumber).toBeNull();
    expect(confirmedCheck(tallyOf(a, a, a, a, a, b, b, b)).accountNumber).toBe('1234567890');
  });

  it('counts a read with dropped digits for the full number', () => {
    const full = read(null, '5473119805', null);
    const short = read(null, '54739805', null);
    const tally = tallyOf(full, full, short, short, short);
    expect(confirmedCheck(tally).accountNumber).toBe('5473119805');
  });

  it('ignores fields a frame missed', () => {
    const tally = tallyOf(...Array.from({ length: 4 }, () => read(CHASE, null, '1052')));
    expect(confirmedCheck(tally)).toEqual(read(CHASE, null, '1052'));
  });
});

describe('looksLikeCheck', () => {
  it('is true for a MICR line, even before the routing number reads cleanly', () => {
    expect(looksLikeCheck([`|:${CHASE}|: 1234567890" 1052`])).toBe(true);
    expect(looksLikeCheck(['|:021000O2|: 1234567890" 1052'])).toBe(true);
  });
  it('is false for other text', () => {
    expect(looksLikeCheck(['PAY TO THE ORDER OF', 'DOLLARS', '1052'])).toBe(false);
    expect(looksLikeCheck([])).toBe(false);
  });
});
