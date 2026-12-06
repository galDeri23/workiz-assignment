/** Pure helpers for the Home "Insights" section. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** YYYY-MM-DD at UTC noon, so no time zone can shift the day. */
const parseDate = (date: string) => new Date(`${date}T12:00:00Z`);

/** "Tue, Nov 24". */
export function dayLabel(date: string): string {
  const d = parseDate(date);
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "8 AM", "12 PM", "3 PM". */
export function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h % 12 === 0 ? 12 : h % 12} ${suffix}`;
}

/** The busiest `size`-hour stretch; null when there were no payments. Ties go to the earlier one. */
export function peakWindow(hourly: readonly number[], size = 3) {
  let best: { start: number; count: number } | null = null;
  for (let start = 0; start + size <= hourly.length; start++) {
    let count = 0;
    for (let h = start; h < start + size; h++) count += hourly[h] ?? 0;
    if (count > 0 && count > (best?.count ?? 0)) best = { start, count };
  }
  if (!best) return null;
  const end = best.start + size;
  const startLabel = hourLabel(best.start);
  const endLabel = hourLabel(end);
  // "12 – 3 PM" when both ends share AM/PM, "11 AM – 2 PM" when they don't.
  const sameHalf = best.start < 12 === end % 24 < 12 && end < 24;
  return {
    ...best,
    end,
    label: sameHalf ? `${startLabel.split(' ')[0]} – ${endLabel}` : `${startLabel} – ${endLabel}`,
  };
}

/** The hours to draw: at least 7 AM – 8 PM, widened to include any hour with payments. */
export function visibleHours(hourly: readonly number[]): number[] {
  const used = hourly.flatMap((n, h) => (n > 0 ? [h] : []));
  const from = Math.min(7, ...used);
  const to = Math.max(20, ...used);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** Heatmap shade 0–4: 0 is no payments, 4 is the busiest day in the window. */
export function heatLevel(collectedCents: number, maxCents: number): 0 | 1 | 2 | 3 | 4 {
  if (collectedCents <= 0 || maxCents <= 0) return 0;
  const r = collectedCents / maxCents;
  return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1;
}

/**
 * Lays days (oldest first, consecutive) out as calendar weeks, Sunday first; `null` pads
 * the first week before the first day and the last week after the last.
 */
export function calendarWeeks<T extends { date: string }>(days: readonly T[]): (T | null)[][] {
  if (days.length === 0) return [];
  const cells: (T | null)[] = Array.from(
    { length: parseDate(days[0]!.date).getUTCDay() },
    () => null,
  );
  cells.push(...days);
  while (cells.length % 7) cells.push(null);
  const weeks: (T | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Working day used for the pace projection. */
export const WORKDAY = { startHour: 8, endHour: 18 } as const;

export interface Pace {
  /** What today ends at if the rate so far holds until the end of the working day. */
  projectedCents: number;
  /** When the goal is reached at this rate; null if not before the working day ends. */
  goalAt: Date | null;
}

/**
 * Today's pace, from what was collected since the working day began. Null outside working
 * hours, before half an hour of data, with nothing collected yet, or once the goal is met.
 */
export function todayPace(collectedCents: number, goalCents: number, now: Date): Pace | null {
  const start = new Date(now);
  start.setHours(WORKDAY.startHour, 0, 0, 0);
  const end = new Date(now);
  end.setHours(WORKDAY.endHour, 0, 0, 0);
  const elapsedH = (now.getTime() - start.getTime()) / 3_600_000;
  if (collectedCents <= 0 || elapsedH < 0.5 || now >= end || collectedCents >= goalCents) {
    return null;
  }
  const perHour = collectedCents / elapsedH;
  const projectedCents = Math.round(perHour * (WORKDAY.endHour - WORKDAY.startHour));
  const goalAt = new Date(now.getTime() + ((goalCents - collectedCents) / perHour) * 3_600_000);
  return { projectedCents, goalAt: goalAt <= end ? goalAt : null };
}

/** "3:40 PM". */
export function clockLabel(d: Date): string {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}
