import { checkCardNumber, formatCardNumber, parseExpiry } from '@workiz/shared';
import {
  findCardholderName,
  findCardNumber,
  findExpiry,
  looksLikeCard,
  type ScannedCard,
  splitDigitRows,
} from './card-parser';

/** What one frame showed, for the live preview on the camera. */
export interface LiveCardRead {
  /** Something card-like was in this frame: the frame turns green. */
  inView: boolean;
  /** The number as voted so far, unknown groups as dots (e.g. "4580 4321 •••• 1234"). */
  digits: string | null;
  expiry: string | null;
  name: string | null;
}

export interface CardScanStep {
  live: LiveCardRead;
  /** Everything confirmed so far. */
  found: ScannedCard;
  done: boolean;
}

/** Agreeing frames needed for a number that passes Luhn (Luhn already catches misreads). */
export const READS_WITH_CHECKSUM = 2;
/**
 * Agreeing frames needed per group for a number that fails Luhn, such as the sample
 * numbers printed on demo cards. The card form then flags it as invalid.
 */
export const READS_WITHOUT_CHECKSUM = 3;
/** Frames to keep reading after the number, hoping to also catch expiry and name. */
export const EXTRA_FRAMES_AFTER_NUMBER = 2;

type Tally = Map<string, number>;

const add = (tally: Tally, value: string) => tally.set(value, (tally.get(value) ?? 0) + 1);

/** The most-read value and how far ahead of the runner-up it is. */
function leader(tally: Tally): { value: string; votes: number; lead: number } | null {
  const sorted = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return null;
  const [value, votes] = sorted[0]!;
  return { value, votes, lead: votes - (sorted[1]?.[1] ?? 0) };
}

/** Matching digits at the same positions: how alike two equal-length groups are. */
function sameDigits(a: string, b: string): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) n++;
  return n;
}

/**
 * The card scanner's decisions, frame by frame, without the camera. Pure, so the
 * same logic runs in the app and in tests and benchmarks on recorded OCR output.
 *
 * The number is voted group by group (4-4-4-4) across frames. Embossed digits on a
 * patterned card are rarely all read in one frame, but each group is read in most
 * frames, and the right reading wins the vote. Partial reads ("4580 4321 678 1234")
 * still vote for the groups they did read, placed by line position or by matching
 * groups already known.
 */
export function createCardScanSession() {
  const groups: Tally[] = [new Map(), new Map(), new Map(), new Map()];
  // Per group, per digit position: different frames misread different digits.
  const digitVotes: Tally[][] = groups.map(() => [0, 1, 2, 3].map(() => new Map()));
  const vote = (i: number, g: string) => {
    add(groups[i]!, g);
    [...g].forEach((d, k) => add(digitVotes[i]![k]!, d));
  };
  const expiries: Tally = new Map();
  const names: Tally = new Map();
  let number: string | null = null;
  let framesSinceNumber = 0;

  const voteRow = (row: string[]) => {
    if (row.length === 4) {
      row.forEach((g, i) => g.length === 4 && vote(i, g));
      return;
    }
    // Two or three groups: place them where they best match groups already known.
    const fours = row.length >= 2 && row.length <= 3 && row.every((g) => g.length === 4);
    if (!fours) return;
    let best: { offset: number; score: number } | null = null;
    let tie = false;
    for (let offset = 0; offset + row.length <= 4; offset++) {
      let score = 0;
      row.forEach((g, j) => {
        const known = leader(groups[offset + j]!);
        if (known) score += sameDigits(g, known.value) >= 3 ? 1 : -1;
      });
      if (!best || score > best.score) [best, tie] = [{ offset, score }, false];
      else if (score === best.score) tie = true;
    }
    // Needs at least one group to line up with a known one, and no equally good spot.
    if (best && best.score >= 1 && !tie) {
      row.forEach((g, j) => vote(best.offset + j, g));
    }
  };

  /** Each digit is the one most frames read at that position. */
  const votedNumber = (): { digits: string; confirmed: boolean } | null => {
    const leaders = digitVotes.flat().map(leader);
    if (leaders.some((l) => !l || l.lead < 1)) return null;
    const digits = leaders.map((l) => l!.value).join('');
    const needed = checkCardNumber(digits) === null ? READS_WITH_CHECKSUM : READS_WITHOUT_CHECKSUM;
    return { digits, confirmed: leaders.every((l) => l!.lead >= needed - 1 && l!.votes >= needed) };
  };

  const confirmed = (tally: Tally) => {
    const l = leader(tally);
    return l && l.votes >= 2 && l.lead >= 1 ? l.value : null;
  };

  return {
    push(lines: readonly string[]): CardScanStep {
      if (number) framesSinceNumber++;
      const expiry = findExpiry(lines);
      const name = findCardholderName(lines);
      if (expiry && parseExpiry(expiry)) add(expiries, expiry);
      if (name) add(names, name);

      if (!number) {
        // One frame with a full number that passes Luhn is enough: Luhn catches any
        // single misread digit.
        const valid = findCardNumber(lines);
        if (valid) number = valid;
        else {
          for (const row of splitDigitRows(lines)) voteRow(row);
          const voted = votedNumber();
          if (voted?.confirmed) number = formatCardNumber(voted.digits);
        }
      }

      const found: ScannedCard = {
        number,
        expiry: confirmed(expiries),
        cardholderName: confirmed(names),
      };
      const done =
        !!number &&
        ((!!found.expiry && !!found.cardholderName) ||
          framesSinceNumber >= EXTRA_FRAMES_AFTER_NUMBER);

      const partial = digitVotes
        .map((group) => group.map((d) => leader(d)?.value ?? '•').join(''))
        .join(' ');
      return {
        live: {
          inView: looksLikeCard(lines),
          digits: number ?? (partial === '•••• •••• •••• ••••' ? null : partial),
          expiry,
          name,
        },
        found,
        done,
      };
    },
  };
}
