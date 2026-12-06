import { describe, expect, it } from 'vitest';
import {
  calendarWeeks,
  clockLabel,
  dayLabel,
  heatLevel,
  hourLabel,
  peakWindow,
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
