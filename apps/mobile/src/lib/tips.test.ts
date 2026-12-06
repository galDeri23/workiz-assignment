import { describe, expect, it } from 'vitest';
import { parseCustomTip, percentTipCents, tipBreakdown } from './tips';

describe('percentTipCents', () => {
  it('rounds down to whole dollars, like the Workiz reader screen', () => {
    expect(percentTipCents(55_000, 15)).toBe(8_200);
    expect(percentTipCents(55_000, 20)).toBe(11_000);
    expect(percentTipCents(55_000, 25)).toBe(13_700);
  });

  it('keeps the cents of the payment (the .13 demo decline still works)', () => {
    const base = 5_013;
    expect((base + percentTipCents(base, 15)) % 100).toBe(13);
  });

  it('gives no tip on small amounts', () => {
    expect(percentTipCents(500, 15)).toBe(0);
  });
});

describe('parseCustomTip', () => {
  it('accepts dollars with optional cents and a leading $', () => {
    expect(parseCustomTip('12', 10_000)).toEqual({ ok: true, cents: 1_200 });
    expect(parseCustomTip('$12.5', 10_000)).toEqual({ ok: true, cents: 1_250 });
    expect(parseCustomTip(' 0.99 ', 10_000)).toEqual({ ok: true, cents: 99 });
  });

  it('treats empty as no tip', () => {
    expect(parseCustomTip('', 10_000)).toEqual({ ok: true, cents: 0 });
  });

  it('rejects malformed input', () => {
    expect(parseCustomTip('12.345', 10_000).ok).toBe(false);
    expect(parseCustomTip('abc', 10_000).ok).toBe(false);
    expect(parseCustomTip('-5', 10_000).ok).toBe(false);
  });

  it('caps the tip at the payment amount', () => {
    expect(parseCustomTip('100', 10_000)).toEqual({ ok: true, cents: 10_000 });
    expect(parseCustomTip('100.01', 10_000)).toEqual({
      ok: false,
      error: 'Tip can be at most $100.00',
    });
  });
});

describe('tipBreakdown', () => {
  it('reads like the reference', () => {
    expect(tipBreakdown(50_000, 8_200)).toBe('$500 + $82 tip');
    expect(tipBreakdown(125_050, 18_700)).toBe('$1,250.50 + $187 tip');
    expect(tipBreakdown(50_000, 0)).toBe('$500 · no tip');
  });
});
