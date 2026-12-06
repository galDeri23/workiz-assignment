import type { StatsResponse } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import { PaymentsRepo } from '../services/payments-repo';
import { fakePayment, login, makeApp, redis } from './helpers';

const TZ = 'Asia/Jerusalem'; // UTC+2 in December
// "Now" is 6 Dec 2026, 14:00 in Jerusalem.
const now = new Date('2026-12-06T12:00:00Z');

async function stats(tz = TZ): Promise<StatsResponse> {
  const app = await makeApp({ now: () => now });
  const res = await app.inject({
    method: 'GET',
    url: `/stats?tz=${encodeURIComponent(tz)}`,
    headers: { authorization: `Bearer ${await login(app)}` },
  });
  expect(res.statusCode).toBe(200);
  return res.json();
}

describe('GET /stats', () => {
  it('returns zeros and a null success rate with no payments', async () => {
    const s = await stats();
    expect(s.today).toEqual({ collectedCents: 0, count: 0, previousCollectedCents: 0 });
    expect(s.daily).toHaveLength(7);
    expect(s.daily.at(-1)!.date).toBe('2026-12-06');
    expect(s.successRate).toBeNull();
    expect(s.dailyGoalCents).toBe(150000);
  });

  it('compares today with yesterday up to the same time', async () => {
    const repo = new PaymentsRepo(redis);
    await repo.save(fakePayment('2026-12-06T08:00:00Z', { amountCents: 10000 })); // today 10:00
    await repo.save(fakePayment('2026-12-05T09:00:00Z', { amountCents: 3000 })); // yesterday 11:00
    await repo.save(fakePayment('2026-12-05T15:00:00Z', { amountCents: 50000 })); // yesterday 17:00, later than now
    const s = await stats();
    expect(s.today).toEqual({ collectedCents: 10000, count: 1, previousCollectedCents: 3000 });
  });

  it('buckets by the local day, not the UTC day', async () => {
    const repo = new PaymentsRepo(redis);
    // 5 Dec 23:30 in Jerusalem = 5 Dec 21:30 UTC; 6 Dec 00:30 in Jerusalem = 5 Dec 22:30 UTC.
    await repo.save(fakePayment('2026-12-05T21:30:00Z', { amountCents: 100 }));
    await repo.save(fakePayment('2026-12-05T22:30:00Z', { amountCents: 200 }));
    const s = await stats();
    expect(s.daily.at(-2)).toEqual({ date: '2026-12-05', collectedCents: 100 });
    expect(s.daily.at(-1)).toEqual({ date: '2026-12-06', collectedCents: 200 });
    expect(s.today.collectedCents).toBe(200);

    const utc = await stats('UTC');
    expect(utc.daily.at(-2)).toEqual({ date: '2026-12-05', collectedCents: 300 });
  });

  it('computes the 7-day totals, trend, method split and success rate', async () => {
    const repo = new PaymentsRepo(redis);
    await repo.save(fakePayment('2026-12-01T10:00:00Z', { amountCents: 1000 }));
    await repo.save(
      fakePayment('2026-12-02T10:00:00Z', { amountCents: 2000, method: 'check', card: undefined }),
    );
    await repo.save(fakePayment('2026-12-03T10:00:00Z', { amountCents: 9999, status: 'failed' }));
    await repo.save(fakePayment('2026-11-26T10:00:00Z', { amountCents: 500 })); // previous 7 days
    await repo.save(fakePayment('2026-11-01T10:00:00Z', { amountCents: 777 })); // out of range
    const s = await stats();
    expect(s.last7Days).toEqual({ collectedCents: 3000, count: 2, previousCollectedCents: 500 });
    expect(s.methodSplit).toEqual({ cardCents: 1000, checkCents: 2000 });
    expect(s.successRate).toBeCloseTo(2 / 3);
    expect(s.recent).toHaveLength(5);
  });

  it('rejects an invalid time zone', async () => {
    const app = await makeApp({ now: () => now });
    const res = await app.inject({
      method: 'GET',
      url: '/stats?tz=Mars/Base',
      headers: { authorization: `Bearer ${await login(app)}` },
    });
    expect(res.statusCode).toBe(400);
  });
});
