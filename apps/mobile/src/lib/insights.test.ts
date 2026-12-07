import { describe, expect, it } from 'vitest';
import {
  calendarWeeks,
  clockLabel,
  dayLabel,
  heatLevel,
  hourLabel,
  jobsToGo,
  outlookText,
  peakWindow,
  shareAt,
  todayPace,
  visibleHours,
} from './insights';

const hours = (counts: Record<number, number>) =>
  Array.from({ length: 24 }, (_, h) => counts[h] ?? 0);

describe('labels', () => {
  it('formats days and hours', () => {
    expect(dayLabel('2026-11-24')).toBe('Tue, Nov 24');
    expect(hourLabel(0)).toBe('12 AM');
    expect(hourLabel(12)).toBe('12 PM');
    expect(hourLabel(15)).toBe('3 PM');
    expect(clockLabel(new Date(2026, 11, 6, 15, 7))).toBe('3:07 PM');
  });
});

describe('peakWindow', () => {
  it('is null with no payments', () => {
    expect(peakWindow(hours({}))).toBeNull();
  });

  it('finds the busiest 3 hours and labels them', () => {
    expect(peakWindow(hours({ 9: 1, 12: 4, 13: 3, 14: 2, 18: 5 }))).toMatchObject({
      start: 12,
      end: 15,
      count: 9,
      label: '12 – 3 PM',
    });
  });

  it('spells out both halves across noon', () => {
    expect(peakWindow(hours({ 10: 3, 11: 3, 12: 3 }))!.label).toBe('10 AM – 1 PM');
  });
});

describe('visibleHours', () => {
  it('shows 7 AM – 8 PM, widened for early or late payments', () => {
    expect(visibleHours(hours({}))).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    const wide = visibleHours(hours({ 5: 1, 22: 1 }));
    expect(wide[0]).toBe(5);
    expect(wide.at(-1)).toBe(22);
  });
});

describe('heatLevel', () => {
  it('shades relative to the best day', () => {
    expect(heatLevel(0, 1000)).toBe(0);
    expect(heatLevel(100, 1000)).toBe(1);
    expect(heatLevel(400, 1000)).toBe(2);
    expect(heatLevel(600, 1000)).toBe(3);
    expect(heatLevel(1000, 1000)).toBe(4);
  });
});

describe('calendarWeeks', () => {
  it('aligns on Sunday and pads both ends', () => {
    // 2026-11-24 is a Tuesday; 10 days run to Thursday Dec 3.
    const days = Array.from({ length: 10 }, (_, i) => ({
      date: new Date(Date.UTC(2026, 10, 24 + i)).toISOString().slice(0, 10),
    }));
    const weeks = calendarWeeks(days);
    expect(weeks).toHaveLength(2);
    expect(weeks[0]!.slice(0, 2)).toEqual([null, null]);
    expect(weeks[0]![2]).toEqual({ date: '2026-11-24' });
    expect(weeks[1]![4]).toEqual({ date: '2026-12-03' });
    expect(weeks[1]![5]).toBeNull();
  });
});

describe('todayPace', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 6, h, m);

  it('projects the day and when the goal is reached', () => {
    // $500 by noon = $125/h; 10-hour day → $1,250; $1,000 goal reached 4 h after noon.
    const pace = todayPace(50000, 100000, at(12))!;
    expect(pace.projectedCents).toBe(125000);
    expect(pace.goalAt).toEqual(at(16));
    expect(pace.basis).toBe('workday');
  });

  it('has no goal time when the goal is out of reach today', () => {
    expect(todayPace(10000, 150000, at(12))!.goalAt).toBeNull();
  });

  it('is null with nothing collected, too early, after hours, or once the goal is met', () => {
    expect(todayPace(0, 100000, at(12))).toBeNull();
    expect(todayPace(5000, 100000, at(8, 10))).toBeNull();
    expect(todayPace(5000, 100000, at(19))).toBeNull();
    expect(todayPace(100000, 100000, at(12))).toBeNull();
  });
});

describe('todayPace from a typical day', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 6, h, m);
  // A quarter of the day is usually in by 10:00, half by 13:00, all of it by 17:00.
  const curve = Array.from({ length: 24 }, (_, h) =>
    h < 9 ? 0 : h < 12 ? 0.25 : h < 16 ? 0.5 : 1,
  );

  it('reads the curve between hours', () => {
    expect(shareAt(curve, at(9, 0))).toBe(0);
    expect(shareAt(curve, at(9, 30))).toBeCloseTo(0.125);
    expect(shareAt(curve, at(11, 0))).toBe(0.25);
  });

  it('scales today by how much of a usual day is in by now', () => {
    // $300 by 11:00, when a quarter is usually in → on pace for $1,200.
    const pace = todayPace(30000, 100000, at(11), curve)!;
    expect(pace).toMatchObject({ projectedCents: 120000, basis: 'history' });
    // $1,000 needs 5/6 of the day: between 16:00 (½) and 17:00 (all).
    expect(pace.goalAt!.getHours()).toBe(16);
    expect(pace.goalAt!.getMinutes()).toBe(40);
  });

  it('has no goal time when the day ends short', () => {
    expect(todayPace(10000, 100000, at(11), curve)!.goalAt).toBeNull();
  });

  it('waits until enough of a usual day is in, and stops once the day is done', () => {
    expect(todayPace(5000, 100000, at(9, 10), curve)).toBeNull();
    expect(todayPace(5000, 100000, at(18), curve)).toBeNull();
  });
});

describe('jobsToGo', () => {
  it('rounds up to whole jobs', () => {
    expect(jobsToGo(25000, 10000)).toBe(3);
    expect(jobsToGo(20000, 10000)).toBe(2);
  });

  it('is null with nothing left or no average', () => {
    expect(jobsToGo(0, 10000)).toBeNull();
    expect(jobsToGo(5000, null)).toBeNull();
  });
});

describe('outlookText', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 6, h, m);
  const day = (collectedCents: number, averageTicketCents: number | null = 40000) => ({
    today: { collectedCents, count: 1, previousCollectedCents: 0 },
    dailyGoalCents: 150000,
    insights: { dayCurve: null, averageTicketCents } as never,
  });

  it('celebrates a reached goal', () => {
    expect(outlookText(day(150000), at(12))).toBe('Daily goal reached');
  });

  it('says when the goal lands at this pace', () => {
    // $1,000 by 13:00 = $200/h → the last $500 by 15:30.
    expect(outlookText(day(100000), at(13))).toBe('Goal by 3:30 PM at this pace');
  });

  it('projects the day and counts the jobs still needed', () => {
    expect(outlookText(day(30000), at(13))).toBe('On pace for $600.00 · ~3 more jobs to the goal');
  });

  it('falls back to what is left, outside working hours', () => {
    expect(outlookText(day(30000), at(20))).toBe('$1,200.00 to go · ~3 more jobs at your average');
    expect(outlookText(day(0, null), at(20))).toBe('$1,500.00 to go');
  });
});
