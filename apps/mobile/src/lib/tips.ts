import { formatCents } from '@workiz/shared';

export const TIP_PERCENTS = [15, 20, 25] as const;
export type TipPercent = (typeof TIP_PERCENTS)[number];

/** A tip choice: one of the percentages, a custom amount, or none. */
export type TipChoice =
  { kind: 'percent'; percent: TipPercent } | { kind: 'custom' } | { kind: 'none' };

/**
 * Tips are whole dollars, rounded down (15% of $550 = $82.50 → $82), as on
 * the Workiz card-reader screen. Whole dollars also keep the cents of the payment
 * unchanged, so the demo decline rule (amounts ending in .13) still applies.
 */
export function percentTipCents(baseCents: number, percent: number): number {
  return Math.floor((baseCents * percent) / 100 / 100) * 100;
}

/** Most a tip can be, so a typo can't turn a $50 job into a $5,000 charge. */
export const MAX_TIP_RATIO = 1;

export type CustomTipResult = { ok: true; cents: number } | { ok: false; error: string };

/** Parses a custom tip in dollars ("12", "12.50"). Empty means no tip. */
export function parseCustomTip(input: string, baseCents: number): CustomTipResult {
  const text = input.trim().replace(/^\$/, '');
  if (text === '') return { ok: true, cents: 0 };
  if (!/^\d+(\.\d{1,2})?$/.test(text))
    return { ok: false, error: 'Enter an amount like 12 or 12.50' };
  const cents = Math.round(Number(text) * 100);
  if (cents > baseCents * MAX_TIP_RATIO) {
    return { ok: false, error: `Tip can be at most ${formatCents(baseCents * MAX_TIP_RATIO)}` };
  }
  return { ok: true, cents };
}

/** "$500 + $82 tip" · "$500 · no tip". Whole-dollar amounts drop the cents, as on the reference. */
export function tipBreakdown(baseCents: number, tipCents: number): string {
  const short = (c: number) =>
    c % 100 === 0 ? `$${(c / 100).toLocaleString('en-US')}` : formatCents(c);
  return tipCents > 0
    ? `${short(baseCents)} + ${short(tipCents)} tip`
    : `${short(baseCents)} · no tip`;
}
