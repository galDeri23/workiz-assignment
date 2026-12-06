import type { Payment } from '@workiz/shared';

export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = { day: 'Day', week: 'Week', month: 'Month' };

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

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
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
export function reportRange(period: Period, offset: number, now: Date = new Date()): ReportRange {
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
