/** Pure helpers for the Home "Insights" section. */

import type { StatsResponse } from '@workiz/shared';
import { formatCents } from './format';
import { goalProgress } from './stats';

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
  /** What today ends at if the day keeps its shape (or, with no history, its rate). */
  projectedCents: number;
  /** When the goal is reached at this pace; null if not today. */
  goalAt: Date | null;
  /** `history`: from how your past days filled up. `workday`: a flat rate, 8 AM – 6 PM. */
  basis: 'history' | 'workday';
}

/** Below this share of a typical day, it's too early to project from history. */
const MIN_SHARE = 0.1;
const STEP_MS = 5 * 60_000;

/** Share of a typical day's total collected by `at`, read off the hourly curve. */
export function shareAt(curve: readonly number[], at: Date): number {
  const h = at.getHours();
  const before = h > 0 ? (curve[h - 1] ?? 0) : 0;
  const after = curve[h] ?? before;
  return before + (after - before) * ((at.getMinutes() + at.getSeconds() / 60) / 60);
}

/**
 * Today's pace. With a typical-day curve (`dayCurve` from /stats), today is scaled by how
 * much of a usual day is normally in by now; without one, a flat rate over the working day.
 * Null with nothing collected yet, too early to tell, after the day is done, or once the
 * goal is met.
 */
export function todayPace(
  collectedCents: number,
  goalCents: number,
  now: Date,
  curve?: readonly number[] | null,
): Pace | null {
  if (collectedCents <= 0 || collectedCents >= goalCents) return null;
  return curve
    ? historyPace(collectedCents, goalCents, now, curve)
    : workdayPace(collectedCents, goalCents, now);
}

function historyPace(
  collectedCents: number,
  goalCents: number,
  now: Date,
  curve: readonly number[],
): Pace | null {
  const shareNow = shareAt(curve, now);
  if (shareNow < MIN_SHARE || shareNow >= 0.999) return null;
  const projectedCents = Math.round(collectedCents / shareNow);
  let goalAt: Date | null = null;
  if (projectedCents >= goalCents) {
    const midnight = new Date(now);
    midnight.setHours(23, 59, 59, 0);
    for (let t = now.getTime() + STEP_MS; t <= midnight.getTime(); t += STEP_MS) {
      const at = new Date(t);
      // Half a cent of slack absorbs floating-point error at exact boundaries.
      if ((collectedCents * shareAt(curve, at)) / shareNow >= goalCents - 0.5) {
        goalAt = at;
        break;
      }
    }
  }
  return { projectedCents, goalAt, basis: 'history' };
}

function workdayPace(collectedCents: number, goalCents: number, now: Date): Pace | null {
  const start = new Date(now);
  start.setHours(WORKDAY.startHour, 0, 0, 0);
  const end = new Date(now);
  end.setHours(WORKDAY.endHour, 0, 0, 0);
  const elapsedH = (now.getTime() - start.getTime()) / 3_600_000;
  if (elapsedH < 0.5 || now >= end) return null;
  const perHour = collectedCents / elapsedH;
  const projectedCents = Math.round(perHour * (WORKDAY.endHour - WORKDAY.startHour));
  const goalAt = new Date(now.getTime() + ((goalCents - collectedCents) / perHour) * 3_600_000);
  return { projectedCents, goalAt: goalAt <= end ? goalAt : null, basis: 'workday' };
}

/** About how many average jobs cover what's left; null without an average to go by. */
export function jobsToGo(remainingCents: number, averageTicketCents: number | null): number | null {
  if (!averageTicketCents || averageTicketCents <= 0 || remainingCents <= 0) return null;
  return Math.ceil(remainingCents / averageTicketCents);
}

/** "3:40 PM". */
export function clockLabel(d: Date): string {
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Where the day is heading, in one line: done, when the goal lands, or what's missing. */
export function outlookText(
  stats: Pick<StatsResponse, 'today' | 'dailyGoalCents' | 'insights'>,
  now: Date = new Date(),
): string {
  const collected = stats.today.collectedCents;
  const goal = goalProgress(collected, stats.dailyGoalCents);
  if (goal.reached) return 'Daily goal reached';
  const jobs = jobsToGo(goal.remainingCents, stats.insights.averageTicketCents);
  const jobsText = jobs ? `~${jobs} more ${jobs === 1 ? 'job' : 'jobs'}` : null;
  const pace = todayPace(collected, stats.dailyGoalCents, now, stats.insights.dayCurve);
  if (pace?.goalAt) return `Goal by ${clockLabel(pace.goalAt)} at this pace`;
  if (pace) {
    return `On pace for ${formatCents(pace.projectedCents)}${jobsText ? ` · ${jobsText} to the goal` : ''}`;
  }
  return `${formatCents(goal.remainingCents)} to go${jobsText ? ` · ${jobsText} at your average` : ''}`;
}
