import { describe, expect, it } from 'vitest';
import {
  EMPTY_SCAN,
  findCardholderName,
  findCardNumber,
  findPrintedCardNumber,
  findExpiry,
  isScanComplete,
  isUsableExpiry,
  liveCardDigits,
  voteCardNumber,
  looksLikeCard,
  mergeScans,
  parseCardText,
} from './card-parser';

describe('findCardNumber', () => {
  it('reads a number printed in groups', () => {
    expect(findCardNumber(['BANK OF DEMO', '4242 4242 4242 4242', 'VISA'])).toBe(
      '4242 4242 4242 4242',
    );
  });

  it('reads an Amex number in 4-6-5 groups', () => {
    expect(findCardNumber(['3782 822463 10005'])).toBe('3782 822463 10005');
  });

  it('reads a number with no spaces', () => {
    expect(findCardNumber(['5555555555554444'])).toBe('5555 5555 5555 4444');
  });

  it('joins groups split across OCR lines', () => {
    expect(findCardNumber(['4242 4242', '4242 4242', 'JANE DOE'])).toBe('4242 4242 4242 4242');
  });

  it('fixes letters OCR mistakes for digits', () => {
    expect(findCardNumber(['42A2'])).toBeNull();
    expect(findCardNumber(['4242 4Z42 4242 4242'])).toBe('4242 4242 4242 4242');
    expect(findCardNumber(['4O00 0000 0000 0002'])).toBe('4000 0000 0000 0002');
    expect(findCardNumber(['6011 l111 1111 1117'])).toBe('6011 1111 1111 1117');
  });

  it('rejects a misread number (Luhn fails)', () => {
    expect(findCardNumber(['4242 4242 4242 4243'])).toBeNull();
  });

  it('ignores unrelated digits around the number', () => {
    expect(findCardNumber(['1800 555 0199', '4111 1111 1111 1111', '08/30'])).toBe(
      '4111 1111 1111 1111',
    );
  });

  it('does not join digits separated by a word', () => {
    expect(findCardNumber(['4242 4242 VISA 4242 4242'])).toBeNull();
  });

  it('turns words into nothing, not digits', () => {
    expect(findCardNumber(['GOOD THRU', 'BOSS'])).toBeNull();
  });

  it('returns null when there is nothing', () => {
    expect(findCardNumber([])).toBeNull();
  });
});

describe('findExpiry', () => {
  it('reads MM/YY', () => {
    expect(findExpiry(['VALID THRU 08/30'])).toBe('08/30');
  });

  it('reads MM/YYYY and MM-YY', () => {
    expect(findExpiry(['EXP 11/2029'])).toBe('11/29');
    expect(findExpiry(['EXP 11-29'])).toBe('11/29');
  });

  it('picks the latest date when "valid from" is printed too', () => {
    expect(findExpiry(['VALID FROM 01/24', 'THRU 01/29'])).toBe('01/29');
    expect(findExpiry(['01/29 01/24'])).toBe('01/29');
  });

  it('fixes O and l in dates', () => {
    expect(findExpiry(['O8/3O'])).toBe('08/30');
  });

  it('ignores impossible months and longer dates', () => {
    expect(findExpiry(['13/30'])).toBeNull();
    expect(findExpiry(['12/05/2030'])).toBeNull();
  });

  it('still returns an expired date so the form can say so', () => {
    expect(findExpiry(['01/20'])).toBe('01/20');
  });
});

describe('findCardholderName', () => {
  it('reads an upper-case name', () => {
    expect(findCardholderName(['4242 4242 4242 4242', 'JANE DOE'])).toBe('JANE DOE');
  });

  it('accepts initials, apostrophes and hyphens', () => {
    expect(findCardholderName(["MARY-ANN O'NEIL"])).toBe("MARY-ANN O'NEIL");
    expect(findCardholderName(['JOHN A. SMITH'])).toBe('JOHN A. SMITH');
  });

  it('skips bank and card words', () => {
    expect(
      findCardholderName(['CHASE BANK', 'VALID THRU', 'VISA PLATINUM', 'DEBIT', 'WORLD ELITE']),
    ).toBeNull();
  });

  it('prefers the last candidate (the name is usually at the bottom)', () => {
    expect(findCardholderName(['FIRST NATIONAL', 'JANE DOE'])).toBe('JANE DOE');
  });

  it('skips single words, mixed case and lines with digits', () => {
    expect(findCardholderName(['JANE', 'Jane Doe', 'JANE DOE 2'])).toBeNull();
  });

  it('skips lines longer than the embossing limit', () => {
    expect(findCardholderName(['ALEXANDRIA MAXIMILIANA WOLFESCHLEGEL'])).toBeNull();
  });
});

describe('parseCardText', () => {
  it('reads a whole card front', () => {
    expect(
      parseCardText(['DEMO BANK', '4242 4242 4242 4242', 'VALID THRU 08/30', 'JANE DOE', 'VISA']),
    ).toEqual({ number: '4242 4242 4242 4242', expiry: '08/30', cardholderName: 'JANE DOE' });
  });
});

describe('mergeScans / isScanComplete', () => {
  const number = '4242 4242 4242 4242';

  it('keeps the first value read for each field', () => {
    const a = mergeScans(EMPTY_SCAN, { number, expiry: null, cardholderName: null });
    const b = mergeScans(a, { number: null, expiry: '08/30', cardholderName: 'JANE DOE' });
    expect(b).toEqual({ number, expiry: '08/30', cardholderName: 'JANE DOE' });
    expect(mergeScans(b, { ...EMPTY_SCAN, expiry: '09/31' }).expiry).toBe('08/30');
  });

  it('is never complete without a number', () => {
    expect(isScanComplete({ number: null, expiry: '08/30', cardholderName: 'JANE DOE' }, 9)).toBe(
      false,
    );
  });

  it('is complete at once when every field is read', () => {
    expect(isScanComplete({ number, expiry: '08/30', cardholderName: 'JANE DOE' }, 0)).toBe(true);
  });

  it('waits a couple of frames for missing fields, then stops', () => {
    const partial = { number, expiry: '08/30', cardholderName: null };
    expect(isScanComplete(partial, 1)).toBe(false);
    expect(isScanComplete(partial, 2)).toBe(true);
  });
});

describe('isUsableExpiry', () => {
  const now = new Date(2026, 11, 6);
  it('accepts a future date and rejects expired or missing ones', () => {
    expect(isUsableExpiry('08/30', now)).toBe(true);
    expect(isUsableExpiry('01/20', now)).toBe(false);
    expect(isUsableExpiry(null, now)).toBe(false);
  });
});

describe('findPrintedCardNumber', () => {
  it('reads a 4-4-4-4 number even when the checksum fails', () => {
    expect(findCardNumber(['4580 4321 3678 1234'])).toBeNull();
    expect(findPrintedCardNumber(['Cal.', '4580 4321 3678 1234', '01/25'])).toBe(
      '4580 4321 3678 1234',
    );
  });
  it('fixes lookalike characters', () => {
    expect(findPrintedCardNumber(['458O 4321 3678 l234'])).toBe('4580 4321 3678 1234');
  });
  it('reads the Amex 4-6-5 layout', () => {
    expect(findPrintedCardNumber(['3714 496353 98431'])).toBe('3714 496353 98431');
  });
  it('ignores phone numbers, dates and short groups', () => {
    expect(findPrintedCardNumber(['123 - 123456/78', '01/25', '1-800-555-0199'])).toBeNull();
    expect(findPrintedCardNumber(['4580 4321 3678'])).toBeNull();
  });
});

describe('liveCardDigits', () => {
  it('shows the digit groups as printed, valid or not', () => {
    expect(liveCardDigits(['leumi', '4580 4321 3678 1234', 'GOOD THRU 01/22'])).toBe(
      '4580 4321 3678 1234',
    );
  });
  it('shows a partial read', () => {
    expect(liveCardDigits(['4580 4321 36?8'])).toBe('4580 4321');
  });
  it('ignores short numbers and words', () => {
    expect(liveCardDigits(['VISA PLATINUM', '01/22', '12 34'])).toBeNull();
  });
});

describe('looksLikeCard', () => {
  it('is true for a card number, valid or not', () => {
    expect(looksLikeCard(['4242 4242 4242 4242'])).toBe(true);
    expect(looksLikeCard(['4580 4321 3678 1234'])).toBe(true);
  });
  it('is true for an expiry date or 8+ grouped digits', () => {
    expect(looksLikeCard(['VALID THRU 08/30'])).toBe(true);
    expect(looksLikeCard(['4580 4321'])).toBe(true);
  });
  it('is false for a name or unrelated text alone', () => {
    expect(looksLikeCard(['ISRAEL ISRAELI'])).toBe(false);
    expect(looksLikeCard(['google.com/search', 'Gmail YouTube'])).toBe(false);
    expect(looksLikeCard([])).toBe(false);
  });
});

describe('voteCardNumber', () => {
  it('fixes a different misread digit in each frame', () => {
    // 4242 4242 4242 4242 with one wrong digit per frame.
    const reads = ['4242 4242 4842 4242', '4242 4242 4242 4212', '4248 4242 4242 4242'];
    expect(voteCardNumber(reads)).toBe('4242 4242 4242 4242');
  });
  it('needs at least two frames of the same length', () => {
    expect(voteCardNumber(['4242 4242 4242 4242'])).toBeNull();
    expect(voteCardNumber(['4242 4242 4242 4242', '3714 496353 98431'])).toBeNull();
  });
  it('returns nothing when the vote fails Luhn', () => {
    expect(voteCardNumber(['4580 4321 3678 1234', '4580 4321 3678 1234'])).toBeNull();
  });
});
