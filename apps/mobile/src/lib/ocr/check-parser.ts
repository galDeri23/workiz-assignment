import { checkRoutingNumber, isValidAccountNumber, isValidCheckNumber } from '@workiz/shared';

/** What a scan can read off the front of a check. Null means not read reliably. */
export interface ScannedCheck {
  routingNumber: string | null;
  accountNumber: string | null;
  checkNumber: string | null;
}

interface Run {
  digits: string;
}

/** "O" between or next to digits is almost always a zero on a MICR line. */
function fixZeros(line: string): string {
  return line.replace(/(?<=\d)[Oo]+|[Oo]+(?=\d)/g, (os) => '0'.repeat(os.length));
}

/** Digit runs on a line; MICR symbols (⑆ ⑈, often read as ":", "|", "'" or "#") split them. */
function digitRuns(line: string): Run[] {
  return (fixZeros(line).match(/\d+/g) ?? []).map((digits) => ({ digits }));
}

const isRouting = (digits: string) => checkRoutingNumber(digits) === null;

/**
 * Finds the routing number in a line: a 9-digit run that passes the ABA checksum.
 * OCR sometimes reads the transit symbol ⑆ as a "1", so a 10–11 digit run whose
 * first or last 9 digits pass is accepted too.
 */
function findRouting(runs: Run[]): { index: number; routing: string } | null {
  for (const [index, run] of runs.entries()) {
    if (run.digits.length === 9 && isRouting(run.digits)) {
      return { index, routing: run.digits };
    }
  }
  for (const [index, run] of runs.entries()) {
    const d = run.digits;
    if (d.length < 10 || d.length > 11) continue;
    for (const offset of [1, 0, d.length - 9, 2]) {
      const routing = d.slice(offset, offset + 9);
      if (routing.length === 9 && isRouting(routing)) return { index, routing };
    }
  }
  return null;
}

/** A check number printed on its own line (top right), e.g. "1052" or "No. 1052". */
function findPrintedCheckNumber(lines: readonly string[]): string | null {
  for (const line of lines) {
    const match = /^\s*(?:No\.?|#)?\s*(\d{3,6})\s*$/i.exec(fixZeros(line));
    if (match) return match[1]!;
  }
  return null;
}

const withoutLeadingZeros = (digits: string) => digits.replace(/^0+(?=\d)/, '');

/**
 * Reads the MICR line at the bottom of a check: routing, account and check number.
 *
 * Layouts: personal checks print `⑆routing⑆ account⑈ check#`; business checks
 * print `⑈check#⑈ ⑆routing⑆ account⑈`. The check number printed at the top right,
 * when found, decides which group is which. Every field is validated; anything
 * doubtful comes back null so the user rescans instead of paying with a guess.
 */
export function parseCheckText(blocks: readonly string[]): ScannedCheck {
  const lines = blocks.flatMap((b) => b.split('\n'));

  // The MICR line is at the bottom, so search from the last line up.
  let micr: { runs: Run[]; index: number; routing: string; lineIndex: number } | null = null;
  for (let i = lines.length - 1; i >= 0 && !micr; i--) {
    const runs = digitRuns(lines[i]!);
    const found = findRouting(runs);
    if (found) micr = { runs, index: found.index, routing: found.routing, lineIndex: i };
  }

  const printed = findPrintedCheckNumber(lines.filter((_, i) => i !== micr?.lineIndex));
  if (!micr) {
    return {
      routingNumber: null,
      accountNumber: null,
      checkNumber: printed && isValidCheckNumber(printed) ? withoutLeadingZeros(printed) : null,
    };
  }

  // Groups of 1–2 digits are noise from misread symbols.
  const keep = (r: Run) => r.digits.length >= 3;
  const before = micr.runs
    .slice(0, micr.index)
    .filter(keep)
    .map((r) => r.digits);
  const after = micr.runs
    .slice(micr.index + 1)
    .filter(keep)
    .map((r) => r.digits);
  const others = [...before, ...after];

  let account: string | null;
  let check: string | null;

  const printedMatch =
    printed !== null
      ? others.find((g) => withoutLeadingZeros(g) === withoutLeadingZeros(printed))
      : undefined;
  if (printedMatch) {
    check = printedMatch;
    account =
      others.filter((g) => g !== printedMatch).sort((a, b) => b.length - a.length)[0] ?? null;
  } else if (before.length > 0) {
    check = before[before.length - 1]!;
    account = after[0] ?? null;
  } else {
    account = after[0] ?? null;
    check = after[1] ?? printed;
  }

  return {
    routingNumber: micr.routing,
    accountNumber: account && isValidAccountNumber(account) ? account : null,
    checkNumber: check && isValidCheckNumber(check) ? withoutLeadingZeros(check) : null,
  };
}

/** True when every field was read and passes validation. */
export function isCompleteCheck(scan: ScannedCheck): scan is {
  routingNumber: string;
  accountNumber: string;
  checkNumber: string;
} {
  return !!scan.routingNumber && !!scan.accountNumber && !!scan.checkNumber;
}

/** How many times each value was read for each field, across live camera frames. */
export interface CheckTally {
  routingNumber: Record<string, number>;
  accountNumber: Record<string, number>;
  checkNumber: Record<string, number>;
}

export const EMPTY_TALLY: CheckTally = { routingNumber: {}, accountNumber: {}, checkNumber: {} };

/**
 * Frames that must agree on a field before the live scanner trusts it. Only the
 * routing number has a checksum, so agreement between frames is what keeps a
 * misread account or check number out.
 */
export const CHECK_READS_NEEDED = 2;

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
  const best = (counts: Record<string, number>) => {
    const [value, reads] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    return reads >= needed ? value : null;
  };
  return {
    routingNumber: best(tally.routingNumber),
    accountNumber: best(tally.accountNumber),
    checkNumber: best(tally.checkNumber),
  };
}

/**
 * True when a frame shows a check's number line: a valid routing number, or a
 * line with 15+ digits split into groups the way MICR prints them. Drives the
 * scan frame colour (red → green).
 */
export function looksLikeCheck(blocks: readonly string[]): boolean {
  if (parseCheckText(blocks).routingNumber) return true;
  return blocks
    .flatMap((b) => b.split('\n'))
    .some((line) => {
      const runs = digitRuns(line);
      return runs.length >= 2 && runs.reduce((n, r) => n + r.digits.length, 0) >= 15;
    });
}
