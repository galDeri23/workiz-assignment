/** Pure helpers for the Home dashboard. */

export type Trend =
  { direction: 'up' | 'down'; pct: number | null } | { direction: 'flat'; pct: 0 };

/** Change vs the previous period. `pct` is null when there's nothing to compare against. */
export function trend(current: number, previous: number): Trend {
  if (current === previous) return { direction: 'flat', pct: 0 };
  if (previous === 0) return { direction: 'up', pct: null };
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { direction: 'flat', pct: 0 };
  return { direction: pct > 0 ? 'up' : 'down', pct: Math.abs(pct) };
}

export function goalProgress(collectedCents: number, goalCents: number) {
  const ratio = goalCents > 0 ? collectedCents / goalCents : 0;
  return {
    /** 0–1, for drawing the ring. */
    fill: Math.min(1, Math.max(0, ratio)),
    ratio,
    reached: goalCents > 0 && collectedCents >= goalCents,
    remainingCents: Math.max(0, goalCents - collectedCents),
  };
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Weekday of a YYYY-MM-DD date. Parsed at UTC noon so no time zone can shift the day. */
export function weekdayLabel(date: string): string {
  return WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? '';
}

/**
 * Bar heights (0–1) for the 7-day chart. The scale always includes the goal,
 * so the goal line stays on the chart even on slow weeks.
 */
export function chartScale(values: number[], goal: number) {
  const max = Math.max(goal, ...values, 1);
  return {
    bars: values.map((v) => v / max),
    goalAt: goal / max,
  };
}
