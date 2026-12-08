import { checkRoutingNumber, isValidAccountNumber, isValidCheckNumber } from '@workiz/shared';

/** What a scan can read off the front of a check. Null means not read reliably. */
export interface ScannedCheck {
  routingNumber: string | null;
  accountNumber: string | null;
  checkNumber: string | null;
}

/**
 * Letters OCR returns for MICR digits (the E-13B font is unusual): "l25000105",
 * "O0012345b89", "G78912345h". Only applied inside digit-heavy tokens.
 */
const LOOKALIKES: Record<string, string> = {
  '?': '7',
  O: '0',
  o: '0',
  D: '0',
  Q: '0',
  U: '0',
  l: '1',
  I: '1',
  i: '1',
  L: '1',
  '!': '1',
  Z: '2',
  z: '2',
  S: '5',
  s: '5',
  b: '6',
  h: '6',
  G: '6',
  T: '7',
  B: '8',
  g: '9',
  q: '9',
};

/** Digits read from one token, or from tokens joined across stray spaces. */
interface Group {
  digits: string;
  /** Started with a letter: maybe a misread MICR symbol rather than a digit. */
  leadingLetter: boolean;
  /** Ended in "1" right before a symbol: maybe the transit symbol ⑆ read as "1:". */
  trailingTransit: boolean;
  /** The check number printed at the top was found here. */
  isCheck: boolean;
  line: number;
}

/**
 * MICR symbols ⑆ ⑈ ⑇ come back as ":", ";", "|", "'", "\"", "#", "=" or ","; they
 * split the line into chunks. Spaces inside a chunk are often OCR gaps in one number.
 */
const SYMBOLS = /[:;|'"#=,⑆⑈⑇]+/;

/** A token read as digits, or null if it is mostly letters. */
function tokenDigits(token: string): { digits: string; leadingLetter: boolean } | null {
  // A trailing "i" or "!" is the on-us symbol ⑈, not a 1.
  const body = token.replace(/(?<=\d)[i!]$/, '');
  const real = body.replace(/\D/g, '').length;
  if (real === 0 || real * 3 < body.length) return null;
  const mapped = [...body].map((c) => (/\d/.test(c) ? c : (LOOKALIKES[c] ?? c))).join('');
  // Unmapped characters at the edges are stray marks; inside, the token is garbled.
  const trimmed = mapped.replace(/^\D+|\D+$/g, '');
  if (!/^\d+$/.test(trimmed)) return null;
  return { digits: trimmed, leadingLetter: /^\D/.test(body) };
}

/**
 * Lines that hold the amount, the date or words, not the MICR line or check number.
 * A run of letters is a word when it has two or more letters that can't be digit
 * lookalikes: "DATE" is a word, "COL" (a symbol, then "01") is not.
 */
function isTextLine(line: string): boolean {
  if (/[/$]|\d[.,]\d{2}\b/.test(line)) return true;
  return (line.match(/[A-Za-z]{3,}/g) ?? []).some(
    (w) => [...w].filter((c) => !(c in LOOKALIKES)).length >= 2,
  );
}

/** A number printed on its own line (top right on a check), e.g. "1052", "No. 1052", "0025". */
function standaloneNumber(line: string): string | null {
  const body = line.replace(/^\s*(?:No\.?|#)\s*/i, '').trim();
  if (body === '' || body.includes(' ') || isTextLine(body)) return null;
  const read = tokenDigits(body);
  return read && read.digits.length <= 7 ? read.digits : null;
}

const isRouting = (digits: string) => checkRoutingNumber(digits) === null;
const withoutLeadingZeros = (digits: string) => digits.replace(/^0+(?=\d)/, '');
const sameNumber = (a: string, b: string) => withoutLeadingZeros(a) === withoutLeadingZeros(b);

/**
 * The routing number inside a group. A 9-digit group is taken as is; OCR sometimes
 * reads the transit symbol ⑆ as a digit, so a 10–11 digit group is searched for a
 * window that passes the ABA checksum, or, when none does, drops the end that
 * looks like a misread symbol.
 */
function routingIn(group: Group, verifiedOnly: boolean): string | null {
  const d = group.digits;
  if (d.length === 9) return !verifiedOnly || isRouting(d) ? d : null;
  if (d.length < 10 || d.length > 11) return null;
  for (const offset of [1, 0, d.length - 9, 2]) {
    const window = d.slice(offset, offset + 9);
    if (window.length === 9 && isRouting(window)) return window;
  }
  if (verifiedOnly || d.length !== 10) return null;
  if (group.trailingTransit) return d.slice(0, 9);
  return group.leadingLetter ? d.slice(1) : null;
}

type Token = { digits: string; leadingLetter: boolean };

const join = (tokens: readonly Token[]) => tokens.map((t) => t.digits).join('');

/** True when joined tokens are the printed check number (a leading letter may be a symbol). */
function matchesPrinted(tokens: readonly Token[], printed: readonly string[]): boolean {
  const digits = join(tokens);
  return printed.some(
    (p) => sameNumber(p, digits) || (tokens[0]!.leadingLetter && sameNumber(p, digits.slice(1))),
  );
}

/**
 * Turns one chunk (tokens between MICR symbols) into groups. The printed check
 * number is taken off either end first; the rest is one number when it is short
 * enough, else split after the first 9–11 digits (routing, then account).
 */
function chunkGroups(
  chunk: Token[],
  printed: readonly string[],
  line: number,
  beforeSymbol: boolean,
): Group[] {
  const group = (tokens: Token[], isCheck = false, last = false): Group => {
    const digits = join(tokens);
    return {
      digits,
      leadingLetter: tokens[0]!.leadingLetter,
      trailingTransit: last && beforeSymbol && digits.endsWith('1'),
      isCheck,
      line,
    };
  };
  // A lone digit next to a long number is a misread symbol ("4 l2378945b123").
  const long = (t?: Token) => !!t && t.digits.length >= 9;
  chunk = chunk.filter(
    (t, i) => t.digits.length > 1 || !(long(chunk[i - 1]) || long(chunk[i + 1])),
  );
  const out: Group[] = [];
  let tail: Group | null = null;
  for (let n = Math.min(4, chunk.length); n >= 1; n--) {
    if (matchesPrinted(chunk.slice(0, n), printed)) {
      out.push(group(chunk.slice(0, n), true));
      chunk = chunk.slice(n);
      break;
    }
  }
  for (let n = Math.min(4, chunk.length); n >= 1; n--) {
    if (matchesPrinted(chunk.slice(-n), printed)) {
      tail = group(chunk.slice(-n), true);
      chunk = chunk.slice(0, -n);
      break;
    }
  }
  while (chunk.length > 0) {
    let n = chunk.length;
    if (join(chunk).length > 11) {
      const lengths = chunk.map((_, i) => join(chunk.slice(0, i + 1)).length);
      const routingEnd = lengths.findIndex((len) => len >= 9 && len <= 11);
      n = lengths[chunk.length - 1]! <= 17 && routingEnd < 0 ? chunk.length : routingEnd + 1 || 1;
    }
    out.push(group(chunk.slice(0, n), false, n === chunk.length && !tail));
    chunk = chunk.slice(n);
  }
  if (tail) out.push(tail);
  // Groups of 1–2 digits are noise from misread symbols.
  return out.filter((g) => g.isCheck || g.digits.length >= 3);
}

/** Numbers printed on their own lines, and digit groups from every other non-text line. */
function readGroups(blocks: readonly string[]): { printed: string[]; groups: Group[] } {
  const lines = blocks.flatMap((b) => b.split('\n'));
  const printed: string[] = [];
  const micrLines: [string, number][] = [];
  lines.forEach((line, index) => {
    const alone = standaloneNumber(line);
    if (alone !== null) printed.push(alone);
    else if (!isTextLine(line)) micrLines.push([line, index]);
  });

  const groups: Group[] = [];
  for (const [line, index] of micrLines) {
    const pieces = line.split(SYMBOLS);
    pieces.forEach((piece, p) => {
      const beforeSymbol = p < pieces.length - 1;
      // A garbled token breaks the chunk.
      let chunk: Token[] = [];
      const flush = (atEnd: boolean) => {
        if (chunk.length) groups.push(...chunkGroups(chunk, printed, index, atEnd && beforeSymbol));
        chunk = [];
      };
      for (const raw of piece.trim().split(/\s+/)) {
        const read = raw ? tokenDigits(raw) : null;
        if (read) chunk.push(read);
        else flush(false);
      }
      flush(true);
    });
  }
  return { printed, groups };
}

/**
 * Reads the MICR line at the bottom of a check: routing, account and check number.
 *
 * Layouts: personal checks print `⑆routing⑆ account⑈ check#`; business checks
 * print `⑈check#⑈ ⑆routing⑆ account⑈`. In both, the account follows the routing
 * number. ML Kit often splits the MICR line into two blocks, so groups are read
 * across lines. The check number printed at the top right, when found, decides
 * which group is the check number.
 *
 * A routing number that fails the ABA checksum is still returned, so the user sees
 * what was read; `isCompleteCheck` rejects it and the form explains why.
 */
export function parseCheckText(blocks: readonly string[]): ScannedCheck {
  const { printed, groups } = readGroups(blocks);
  const micr = groups.filter((g) => !g.isCheck);

  // The routing number is followed by the account in both layouts. Prefer one that
  // passes the ABA checksum; an account number can pass it by chance, so the first
  // match wins. Unverified candidates come last.
  let routingAt = -1;
  let routing: string | null = null;
  const passes: [verifiedOnly: boolean, needsAccount: boolean][] = [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ];
  for (const [verifiedOnly, needsAccount] of passes) {
    routingAt = micr.findIndex(
      (g, i) => (!needsAccount || i + 1 < micr.length) && routingIn(g, verifiedOnly) !== null,
    );
    if (routingAt >= 0) {
      routing = routingIn(micr[routingAt]!, verifiedOnly);
      break;
    }
  }

  const account = routingAt >= 0 ? (micr[routingAt + 1]?.digits ?? null) : null;

  let check: string | null = null;
  const printedInMicr = groups.find((g) => g.isCheck);
  if (printedInMicr) {
    check = printed.find((p) => printedInMicr.digits.endsWith(withoutLeadingZeros(p))) ?? null;
  } else if (routingAt >= 0) {
    const before = micr[routingAt - 1];
    // Business layout: check number before the routing number on the same line.
    check =
      micr[routingAt + 2]?.digits ??
      (before && before.line === micr[routingAt]!.line ? before.digits : null);
  }
  check ??= printed.find((p) => !account || !sameNumber(p, account)) ?? null;

  return {
    routingNumber: routing,
    accountNumber: account && isValidAccountNumber(account) ? account : null,
    checkNumber: check && isValidCheckNumber(check) ? withoutLeadingZeros(check) : null,
  };
}

/** True when the routing number passes the ABA checksum (the US bank routing check). */
export function isValidRouting(routing: string | null): routing is string {
  return routing !== null && isRouting(routing);
}

/** True when every field was read and passes validation. */
export function isCompleteCheck(scan: ScannedCheck): scan is {
  routingNumber: string;
  accountNumber: string;
  checkNumber: string;
} {
  return isValidRouting(scan.routingNumber) && !!scan.accountNumber && !!scan.checkNumber;
}

/** How many times each value was read for each field, across live camera frames. */
export interface CheckTally {
  routingNumber: Record<string, number>;
  accountNumber: Record<string, number>;
  checkNumber: Record<string, number>;
}

export const EMPTY_TALLY: CheckTally = { routingNumber: {}, accountNumber: {}, checkNumber: {} };

/**
 * Frames that must read a field before the live scanner trusts it, and how far the
 * winning value must lead the runner-up. Only the routing number has a checksum, so
 * agreement between frames is what keeps a misread account or check number out;
 * a routing number that passes the checksum needs fewer reads.
 */
export const CHECK_READS_NEEDED = 4;
export const CHECK_LEAD_NEEDED = 2;
const VERIFIED_ROUTING_READS = 2;

/** Adds one frame's reading to the tally. */
export function tallyCheck(tally: CheckTally, scan: ScannedCheck): CheckTally {
  const add = (counts: Record<string, number>, value: string | null) =>
    value ? { ...counts, [value]: (counts[value] ?? 0) + 1 } : counts;
  return {
    routingNumber: add(tally.routingNumber, scan.routingNumber),
    accountNumber: add(tally.accountNumber, scan.accountNumber),
    checkNumber: add(tally.checkNumber, scan.checkNumber),
  };
}

/** Each field's most-read value, once it was read at least `needed` times. */
export function confirmedCheck(tally: CheckTally, needed = CHECK_READS_NEEDED): ScannedCheck {
  const best = (counts: Record<string, number>, verified?: (value: string) => boolean) => {
    const reads = Object.entries(counts);
    // OCR drops digits far more often than it adds them, so a read that fits inside a
    // longer one (70125698 in 7012345698) also counts for it, once that was read twice.
    const scored = reads.map(([value, own]) => {
      const absorbed = reads
        .filter(([other]) => other.length < value.length && isSubsequence(other, value))
        .reduce((n, [, c]) => n + c, 0);
      return { value, own, score: own + (own >= 2 ? absorbed : 0) };
    });
    scored.sort((x, y) => y.score - x.score || y.own - x.own);
    const [first, second] = scored;
    if (!first) return null;
    if (verified?.(first.value) && first.own >= Math.min(needed, VERIFIED_ROUTING_READS)) {
      return first.value;
    }
    const lead = Math.min(CHECK_LEAD_NEEDED, needed);
    return first.score >= needed && first.score - (second?.score ?? 0) >= lead ? first.value : null;
  };
  return {
    routingNumber: best(tally.routingNumber, isRouting),
    accountNumber: best(tally.accountNumber),
    checkNumber: best(tally.checkNumber),
  };
}

/** True when every character of `short` appears in `long` in order. */
function isSubsequence(short: string, long: string): boolean {
  let i = 0;
  for (const c of long) if (c === short[i]) i++;
  return i === short.length;
}

/**
 * True when a frame shows a check's number line: a routing number with an account
 * after it, or a line of 15+ digits in groups the way MICR prints them. Drives the
 * scan frame colour (red → green).
 */
export function looksLikeCheck(blocks: readonly string[]): boolean {
  const scan = parseCheckText(blocks);
  if (scan.routingNumber !== null && scan.accountNumber !== null) return true;
  const perLine = new Map<number, number>();
  for (const g of readGroups(blocks).groups) {
    perLine.set(g.line, (perLine.get(g.line) ?? 0) + g.digits.length);
  }
  return [...perLine.values()].some((n) => n >= 15);
}
