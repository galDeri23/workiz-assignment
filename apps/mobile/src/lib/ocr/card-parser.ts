import {
  checkCardNumber,
  checkExpiry,
  formatCardNumber,
  isValidCardholderName,
  parseExpiry,
} from '@workiz/shared';

/** What a scan can read off the front of a card. The CVV is never scanned. */
export interface ScannedCard {
  /** Formatted in groups, e.g. "4242 4242 4242 4242". */
  number: string | null;
  /** "MM/YY". */
  expiry: string | null;
  cardholderName: string | null;
}

export const EMPTY_SCAN: ScannedCard = { number: null, expiry: null, cardholderName: null };

/** Characters OCR often reads instead of digits on embossed or printed numbers. */
const LOOKALIKES: Record<string, string> = {
  O: '0',
  o: '0',
  D: '0',
  Q: '0',
  I: '1',
  l: '1',
  i: '1',
  '|': '1',
  '!': '1',
  Z: '2',
  z: '2',
  S: '5',
  s: '5',
  G: '6',
  b: '6',
  T: '7',
  B: '8',
  g: '9',
};

/**
 * A token that is mostly digits, with lookalikes fixed ("42O4" → "4204").
 * Returns null for real words, so "VISA" or "BANK" never become digits.
 */
function digitToken(token: string): string | null {
  let digits = 0;
  let out = '';
  for (const ch of token) {
    if (ch >= '0' && ch <= '9') {
      digits++;
      out += ch;
    } else if (LOOKALIKES[ch]) {
      out += LOOKALIKES[ch];
    } else if (ch === '-' || ch === '.') {
      continue;
    } else {
      return null;
    }
  }
  return out.length > 0 && digits * 2 > out.length ? out : null;
}

/**
 * Finds a card number: consecutive digit groups (across line breaks too) that form
 * 13–19 digits of a supported brand with a valid Luhn checksum. A misread digit
 * fails Luhn, so a wrong number is very unlikely to get through.
 */
export function findCardNumber(lines: readonly string[]): string | null {
  // Runs of consecutive digit tokens; any word breaks a run.
  const runs: string[][] = [[]];
  for (const line of lines) {
    for (const raw of line.split(/\s+/)) {
      if (!raw) continue;
      const digits = digitToken(raw);
      if (digits) runs[runs.length - 1]!.push(digits);
      else if (runs[runs.length - 1]!.length) runs.push([]);
    }
  }

  let best: string | null = null;
  for (const run of runs) {
    for (let start = 0; start < run.length; start++) {
      let candidate = '';
      for (let end = start; end < run.length; end++) {
        candidate += run[end];
        if (candidate.length > 19) break;
        if (candidate.length >= 13 && checkCardNumber(candidate) === null) {
          if (!best || candidate.length > best.length) best = candidate;
        }
      }
    }
  }
  return best ? formatCardNumber(best) : null;
}

/**
 * Finds a number printed in the usual card layout (4-4-4-4, or 4-6-5 for Amex)
 * even when it fails the Luhn check, e.g. a sample card in an ad or a misread digit.
 * The scanner accepts it only after reading the same digits several times; the card
 * form then flags it as invalid, so the user sees what was read and can fix it.
 */
export function findPrintedCardNumber(lines: readonly string[]): string | null {
  for (const line of lines) {
    for (const row of line.split('\n')) {
      const tokens = row.trim().split(/\s+/).map(digitToken);
      for (let i = 0; i < tokens.length; i++) {
        const four = tokens.slice(i, i + 4);
        if (four.length === 4 && four.every((t) => t?.length === 4)) {
          return formatCardNumber(four.join(''));
        }
        const amex = tokens.slice(i, i + 3);
        if (amex.map((t) => t?.length).join('-') === '4-6-5') {
          return formatCardNumber(amex.join(''));
        }
      }
    }
  }
  return null;
}

/**
 * The digits seen in one frame, grouped as printed, for the live preview on the
 * camera: the longest row of digit groups (at least 6 digits). Not validated.
 */
export function liveCardDigits(lines: readonly string[]): string | null {
  let best: string[] = [];
  for (const line of lines) {
    for (const row of line.split('\n')) {
      let run: string[] = [];
      for (const raw of row.trim().split(/\s+/)) {
        const digits = raw ? digitToken(raw) : null;
        if (digits && digits.length >= 3) run.push(digits);
        else run = [];
        if (run.join('').length > best.join('').length) best = [...run];
      }
    }
  }
  return best.join('').length >= 6 ? best.join(' ') : null;
}

/**
 * True when a frame shows something card-like where the scanner reads best:
 * a card number (valid or not), an expiry date, or at least 8 digits in groups.
 * Drives the frame colour (red → green). A name alone doesn't count: lots of
 * things around a card have upper-case words.
 */
export function looksLikeCard(lines: readonly string[]): boolean {
  if (findCardNumber(lines) || findPrintedCardNumber(lines) || findExpiry(lines)) return true;
  return (liveCardDigits(lines)?.replace(/\D/g, '').length ?? 0) >= 8;
}

/**
 * Builds a card number from several frames, digit by digit: each position takes
 * the digit most frames agree on. Embossed digits catch the light differently in
 * every frame, so each frame tends to misread a different digit; together they
 * usually agree on the right one. Only a result that passes Luhn is returned.
 *
 * @param reads Printed numbers from recent frames (see findPrintedCardNumber).
 */
export function voteCardNumber(reads: readonly string[]): string | null {
  const byLength = new Map<number, string[]>();
  for (const read of reads) {
    const digits = read.replace(/\D/g, '');
    byLength.set(digits.length, [...(byLength.get(digits.length) ?? []), digits]);
  }
  for (const group of byLength.values()) {
    if (group.length < 2) continue;
    let voted = '';
    for (let i = 0; i < group[0]!.length; i++) {
      const counts = new Map<string, number>();
      for (const digits of group) counts.set(digits[i]!, (counts.get(digits[i]!) ?? 0) + 1);
      voted += [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    }
    if (checkCardNumber(voted) === null) return formatCardNumber(voted);
  }
  return null;
}

/** How many recent frames the vote looks at. */
export const VOTE_FRAMES = 6;

/** Same printed number in this many frames before it's used without a valid checksum. */
export const UNVERIFIED_NUMBER_READS = 3;

function fixLookalikes(text: string): string {
  return text.replace(/[^0-9]/g, (ch) => LOOKALIKES[ch] ?? ch);
}

const EXPIRY_PATTERN = /(?<![\d/])([0-9OoIl]{2})\s?[/\\-]\s?([0-9OoIl]{4}|[0-9OoIl]{2})(?![\d/])/g;

/**
 * Finds the expiry date. Cards may also print "valid from", so the latest date wins.
 * An expired date is still returned so the form can say it's expired.
 */
export function findExpiry(lines: readonly string[]): string | null {
  let best: { value: string; order: number } | null = null;
  for (const match of lines.join('\n').matchAll(EXPIRY_PATTERN)) {
    // The pattern already pins the shape, so swap lookalikes without the majority rule.
    const month = fixLookalikes(match[1]!);
    const year = fixLookalikes(match[2]!);
    const value = `${month}/${year.slice(-2)}`;
    const parsed = parseExpiry(value);
    if (!parsed) continue;
    const order = parsed.year * 12 + parsed.month;
    if (!best || order > best.order) best = { value, order };
  }
  return best?.value ?? null;
}

/** Words printed on cards that are never part of the holder's name. */
const NOT_A_NAME =
  /\b(VISA|MASTER\s?CARD|MASTERCARD|AMERICAN|EXPRESS|AMEX|DISCOVER|BANK|BANCO|DEBIT|CREDIT|CARD|VALID|THRU|THROUGH|FROM|GOOD|MEMBER|SINCE|EXPIRES?|EXP|MONTH|YEAR|PLATINUM|GOLD|SILVER|CLASSIC|BUSINESS|CORPORATE|ELECTRON|WORLD|ELITE|SIGNATURE|INFINITE|REWARDS|PREFERRED|INTERNATIONAL|CONTACTLESS|AUTHORIZED|CUSTOMER|SERVICE|USA|LLC|INC)\b/i;

/**
 * Finds the cardholder name: an upper-case line of 2–4 words made of letters,
 * without card or bank words. The last such line wins, since bank names are
 * usually printed at the top and the holder's name at the bottom.
 */
export function findCardholderName(lines: readonly string[]): string | null {
  let found: string | null = null;
  for (const raw of lines) {
    for (const line of raw.split('\n')) {
      const text = line.trim().replace(/\s+/g, ' ');
      if (!/^[A-Z][A-Z.'-]*( [A-Z][A-Z.'-]*){1,3}$/.test(text)) continue;
      if (NOT_A_NAME.test(text)) continue;
      if (text.replace(/[^A-Z]/g, '').length < 4) continue;
      if (isValidCardholderName(text)) found = text;
    }
  }
  return found;
}

/** Reads everything it can from one frame's OCR text. */
export function parseCardText(lines: readonly string[]): ScannedCard {
  return {
    number: findCardNumber(lines),
    expiry: findExpiry(lines),
    cardholderName: findCardholderName(lines),
  };
}

/** Combines frames: the first value read for each field sticks. */
export function mergeScans(acc: ScannedCard, next: ScannedCard): ScannedCard {
  return {
    number: acc.number ?? next.number,
    expiry: acc.expiry ?? next.expiry,
    cardholderName: acc.cardholderName ?? next.cardholderName,
  };
}

/** Frames to keep reading after the number, hoping to also catch expiry and name. */
export const EXTRA_FRAMES_AFTER_NUMBER = 2;

/**
 * Done when every field is read, or the number is read and a couple more frames
 * didn't add anything (many cards print no name, or OCR misses it).
 */
export function isScanComplete(scan: ScannedCard, framesSinceNumber: number): boolean {
  if (!scan.number) return false;
  if (scan.expiry && scan.cardholderName) return true;
  return framesSinceNumber >= EXTRA_FRAMES_AFTER_NUMBER;
}

/** True if the expiry is usable as-is (helps the form decide what to focus). */
export function isUsableExpiry(expiry: string | null, now: Date = new Date()): boolean {
  return !!expiry && checkExpiry(expiry, now) === null;
}
