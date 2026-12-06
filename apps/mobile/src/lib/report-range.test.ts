import type { Payment } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import {
  customRange,
  groupByDay,
  lastSevenDays,
  monthGrid,
  pickDay,
  reportRange,
} from './report-range';

// Sunday Dec 6 2026, 14:30 local time.
const now = new Date(2026, 11, 6, 14, 30);
const local = (y: number, m: number, d: number, h = 0, min = 0, s = 0, ms = 0) =>
  new Date(y, m, d, h, min, s, ms);

describe('reportRange: day', () => {
  it('covers today, midnight to midnight', () => {
    const r = reportRange('day', 0, now);
    expect(r.from).toEqual(local(2026, 11, 6));
    expect(r.to).toEqual(local(2026, 11, 6, 23, 59, 59, 999));
    expect(r.label).toBe('Today');
  });

  it('labels yesterday and older days', () => {
    expect(reportRange('day', -1, now).label).toBe('Yesterday');
    expect(reportRange('day', -3, now).label).toBe('Thu, Dec 3');
  });

  it('adds the year for another year', () => {
    expect(reportRange('day', -340, now).label).toBe('Wed, Dec 31, 2025');
  });

  it('crosses month boundaries', () => {
    expect(reportRange('day', -6, now).from).toEqual(local(2026, 10, 30));
  });
});

describe('reportRange: week', () => {
  it('starts on Sunday', () => {
    const r = reportRange('week', 0, now);
    expect(r.from).toEqual(local(2026, 11, 6));
    expect(r.to).toEqual(local(2026, 11, 12, 23, 59, 59, 999));
    expect(r.label).toBe('This week');
  });

  it('works from midweek', () => {
    const wed = new Date(2026, 11, 9, 8);
    expect(reportRange('week', 0, wed).from).toEqual(local(2026, 11, 6));
  });

  it('labels older weeks with their dates', () => {
    expect(reportRange('week', -1, now).label).toBe('Last week');
    expect(reportRange('week', -2, now).label).toBe('Nov 22 – 28');
    // Spans two months.
    expect(reportRange('week', -14, now).label).toBe('Aug 30 – Sep 5');
  });
});

describe('reportRange: month', () => {
  it('covers the calendar month', () => {
    const r = reportRange('month', 0, now);
    expect(r.from).toEqual(local(2026, 11, 1));
    expect(r.to).toEqual(local(2026, 11, 31, 23, 59, 59, 999));
    expect(r.label).toBe('December 2026');
  });

  it('goes back across years', () => {
    const r = reportRange('month', -12, now);
    expect(r.from).toEqual(local(2025, 11, 1));
    expect(r.label).toBe('December 2025');
  });

  it('handles short months', () => {
    expect(reportRange('month', -10, now).to).toEqual(local(2026, 1, 28, 23, 59, 59, 999));
  });
});

describe('groupByDay', () => {
  const pay = (id: string, d: Date) => ({ id, createdAt: d.toISOString() }) as unknown as Payment;

  it('groups consecutive payments by local day, keeping order', () => {
    const sections = groupByDay(
      [
        pay('a', local(2026, 11, 6, 13)),
        pay('b', local(2026, 11, 6, 9)),
        pay('c', local(2026, 11, 5, 18)),
        pay('d', local(2026, 11, 2, 10)),
      ],
      now,
    );
    expect(sections.map((s) => [s.title, s.data.map((p) => p.id).join('')])).toEqual([
      ['Today', 'ab'],
      ['Yesterday', 'c'],
      ['Wed, Dec 2', 'd'],
    ]);
  });

  it('returns nothing for no payments', () => {
    expect(groupByDay([], now)).toEqual([]);
  });
});

describe('customRange', () => {
  const now = new Date(2026, 11, 6, 15, 0);

  it('covers whole days, in either order', () => {
    const r = customRange(new Date(2026, 11, 3, 18), new Date(2026, 10, 28, 9), now);
    expect(r.from).toEqual(new Date(2026, 10, 28));
    expect(r.to).toEqual(new Date(new Date(2026, 11, 4).getTime() - 1));
    expect(r.label).toBe('Nov 28 – Dec 3');
  });

  it('a single day is labelled once', () => {
    expect(customRange(new Date(2026, 11, 1), new Date(2026, 11, 1), now).label).toBe('Dec 1');
  });

  it('adds the year outside the current one', () => {
    expect(customRange(new Date(2025, 11, 30), new Date(2026, 0, 2), now).label).toBe(
      'Dec 30, 2025 – Jan 2',
    );
  });

  it('last 7 days includes today', () => {
    const r = lastSevenDays(now);
    expect(r.from).toEqual(new Date(2026, 10, 30));
    expect(r.label).toBe('Nov 30 – Dec 6');
  });
});

describe('monthGrid', () => {
  it('starts on Sunday and pads both ends', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const rows = monthGrid(2026, 11);
    expect(rows[0]!.slice(0, 2)).toEqual([null, null]);
    expect(rows[0]![2]).toEqual(new Date(2026, 11, 1));
    expect(rows.every((r) => r.length === 7)).toBe(true);
    expect(rows.flat().filter(Boolean)).toHaveLength(31);
  });
});

describe('pickDay', () => {
  const d = (n: number) => new Date(2026, 11, n);

  it('first tap starts, second ends, third starts over', () => {
    let sel = pickDay({ start: null, end: null }, d(3));
    expect(sel).toEqual({ start: d(3), end: null });
    sel = pickDay(sel, d(5));
    expect(sel).toEqual({ start: d(3), end: d(5) });
    expect(pickDay(sel, d(1))).toEqual({ start: d(1), end: null });
  });

  it('an earlier second tap becomes the start', () => {
    expect(pickDay({ start: d(5), end: null }, d(2))).toEqual({ start: d(2), end: d(5) });
  });
});
