import type { Payment } from '@workiz/shared';

export const PERIODS = ['day', 'week', 'month', 'range', 'all'] as const;
export type Period = (typeof PERIODS)[number];
/** Periods you step through with ‹ ›. `range` is picked on a calendar; `all` has no dates. */
export type StepPeriod = Extract<Period, 'day' | 'week' | 'month'>;

export const PERIOD_LABELS: Record<Period, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  range: 'Range',
  all: 'All',
};

export const isStepPeriod = (p: Period): p is StepPeriod =>
  p === 'day' || p === 'week' || p === 'month';

export interface ReportRange {
  from: Date;
  /** Inclusive end (last millisecond of the period); the server's range is inclusive. */
  to: Date;
  label: string;
}

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const endOf = (nextStart: Date) => new Date(nextStart.getTime() - 1);

function dayLabel(d: Date, now: Date): string {
  const today = startOfDay(now);
  const diff = Math.round((today.getTime() - startOfDay(d).getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const year = d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`;
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}${year}`;
}

/**
 * The calendar period `offset` steps back from now (0 = current), in the device's
 * time zone. Weeks start on Sunday, as on US calendars. Days are built from calendar
 * fields, so daylight-saving days are 23 or 25 hours long, as they should be.
 */
export function reportRange(
  period: StepPeriod,
  offset: number,
  now: Date = new Date(),
): ReportRange {
  if (period === 'day') {
    const from = addDays(startOfDay(now), offset);
    return { from, to: endOf(addDays(from, 1)), label: dayLabel(from, now) };
  }
  if (period === 'week') {
    const thisWeek = addDays(startOfDay(now), -now.getDay());
    const from = addDays(thisWeek, offset * 7);
    const last = addDays(from, 6);
    let label: string;
    if (offset === 0) label = 'This week';
    else if (offset === -1) label = 'Last week';
    else {
      const sameMonth = from.getMonth() === last.getMonth();
      const end = sameMonth
        ? `${last.getDate()}`
        : `${MONTHS_SHORT[last.getMonth()]} ${last.getDate()}`;
      const year = last.getFullYear() === now.getFullYear() ? '' : `, ${last.getFullYear()}`;
      label = `${MONTHS_SHORT[from.getMonth()]} ${from.getDate()} – ${end}${year}`;
    }
    return { from, to: endOf(addDays(from, 7)), label };
  }
  const from = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const next = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  return { from, to: endOf(next), label: `${MONTHS_LONG[from.getMonth()]} ${from.getFullYear()}` };
}

/** "Dec 3", or "Dec 3, 2025" outside the current year. */
export function shortDate(d: Date, now: Date = new Date()): string {
  const year = d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`;
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}${year}`;
}

/**
 * A range picked on the calendar: from the start of the first day to the end of the last,
 * in the device's time zone. The two days may come in either order.
 */
export function customRange(a: Date, b: Date, now: Date = new Date()): ReportRange {
  const [first, last] = a.getTime() <= b.getTime() ? [a, b] : [b, a];
  const from = startOfDay(first);
  const lastDay = startOfDay(last);
  const label =
    from.getTime() === lastDay.getTime()
      ? shortDate(from, now)
      : `${shortDate(from, now)} – ${shortDate(lastDay, now)}`;
  return { from, to: endOf(addDays(lastDay, 1)), label };
}

/** The last 7 days including today: the range the calendar opens with. */
export const lastSevenDays = (now: Date = new Date()) =>
  customRange(addDays(startOfDay(now), -6), now, now);

export const monthTitle = (year: number, month: number) =>
  `${MONTHS_LONG[new Date(year, month, 1).getMonth()]} ${new Date(year, month, 1).getFullYear()}`;

export const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** A month as calendar rows, Sunday first; `null` pads the days before the 1st and after the last. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  const rows: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/**
 * Next selection after tapping `day`: the first tap sets the start, the second the end
 * (swapped if earlier), a third starts over.
 */
export function pickDay(
  sel: { start: Date | null; end: Date | null },
  day: Date,
): { start: Date | null; end: Date | null } {
  if (!sel.start || sel.end) return { start: day, end: null };
  if (day.getTime() < sel.start.getTime()) return { start: day, end: sel.start };
  return { start: sel.start, end: day };
}

export interface DaySection {
  key: string;
  title: string;
  data: Payment[];
}

/** Groups a newest-first list into day sections ("Today", "Yesterday", "Wed, Dec 3"). */
export function groupByDay(payments: readonly Payment[], now: Date = new Date()): DaySection[] {
  const sections: DaySection[] = [];
  for (const p of payments) {
    const d = new Date(p.createdAt);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const last = sections[sections.length - 1];
    if (last?.key === key) last.data.push(p);
    else sections.push({ key, title: dayLabel(d, now), data: [p] });
  }
  return sections;
}
