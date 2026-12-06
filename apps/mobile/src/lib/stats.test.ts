import { describe, expect, it } from 'vitest';
import { chartScale, goalProgress, trend, weekdayLabel } from './stats';

describe('trend', () => {
  it('computes the change in percent', () => {
    expect(trend(150, 100)).toEqual({ direction: 'up', pct: 50 });
    expect(trend(50, 100)).toEqual({ direction: 'down', pct: 50 });
  });
  it('is flat when equal or rounding to 0%', () => {
    expect(trend(0, 0)).toEqual({ direction: 'flat', pct: 0 });
    expect(trend(1001, 1000)).toEqual({ direction: 'flat', pct: 0 });
  });
  it('has no percentage when the previous period was empty', () => {
    expect(trend(500, 0)).toEqual({ direction: 'up', pct: null });
  });
});

describe('goalProgress', () => {
  it('caps the ring at full but keeps the real ratio', () => {
    expect(goalProgress(300, 200)).toMatchObject({
      fill: 1,
      ratio: 1.5,
      reached: true,
      remainingCents: 0,
    });
  });
  it('reports what is left', () => {
    expect(goalProgress(50, 200)).toMatchObject({
      fill: 0.25,
      reached: false,
      remainingCents: 150,
    });
  });
  it('handles a zero goal', () => {
    expect(goalProgress(100, 0)).toMatchObject({ fill: 0, reached: false });
  });
});

describe('weekdayLabel', () => {
  it('reads the date without time zone drift', () => {
    expect(weekdayLabel('2026-12-06')).toBe('Sun');
    expect(weekdayLabel('2026-12-07')).toBe('Mon');
  });
});

describe('chartScale', () => {
  it('scales to the largest day', () => {
    expect(chartScale([100, 400, 200], 200)).toEqual({ bars: [0.25, 1, 0.5], goalAt: 0.5 });
  });
  it('keeps the goal on the chart in a slow week', () => {
    expect(chartScale([10, 20], 100)).toEqual({ bars: [0.1, 0.2], goalAt: 1 });
  });
  it('never divides by zero', () => {
    expect(chartScale([0, 0], 0).bars).toEqual([0, 0]);
  });
});
