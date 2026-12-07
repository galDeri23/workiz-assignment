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

  it('returns empty insights with no payments', async () => {
    const { insights } = await stats();
    expect(insights.streakDays).toBe(0);
    expect(insights.heatmap).toHaveLength(28);
    expect(insights.heatmap[0]!.date).toBe('2026-11-09');
    expect(insights.heatmap.at(-1)!.date).toBe('2026-12-06');
    expect(insights.bestDay).toBeNull();
    expect(insights.hourly).toEqual(Array.from({ length: 24 }, () => 0));
    expect(insights.topCustomers).toEqual([]);
    expect(insights.averageTicketCents).toBeNull();
    expect(insights.largestPayment).toBeNull();
  });

  it('counts the streak back from today, or from yesterday while today is still open', async () => {
    const repo = new PaymentsRepo(redis);
    // Paid on 3, 4 and 5 Dec; nothing on 2 Dec; 1 Dec doesn't count (gap).
    for (const day of ['01', '03', '04', '05']) {
      await repo.save(fakePayment(`2026-12-${day}T10:00:00Z`));
    }
    await repo.save(fakePayment('2026-12-02T10:00:00Z', { status: 'failed' })); // declined: no
    let s = await stats();
    expect(s.insights).toMatchObject({ streakDays: 3, streakIncludesToday: false });

    await repo.save(fakePayment('2026-12-06T07:00:00Z'));
    s = await stats();
    expect(s.insights).toMatchObject({ streakDays: 4, streakIncludesToday: true });
  });

  it('finds the best day, busy hours, top customers and ticket sizes in local time', async () => {
    const repo = new PaymentsRepo(redis);
    const pay = (at: string, amountCents: number, customerName: string) =>
      repo.save(fakePayment(at, { amountCents, customerName }));
    await pay('2026-11-20T10:00:00Z', 50000, 'dana levi'); // 12:00 local, outside 7 days
    await pay('2026-11-20T11:30:00Z', 25000, 'Dana Levi'); // same customer, 13:30; latest spelling wins
    await pay('2026-12-04T10:15:00Z', 9000, 'Omer Cohen'); // 12:15
    await pay('2026-12-05T06:00:00Z', 3000, 'Noa Bar'); // 08:00
    await pay('2026-12-06T08:00:00Z', 90000, 'Omer Cohen'); // today: not a "best day" yet
    await repo.save(fakePayment('2026-12-05T07:00:00Z', { amountCents: 99999, status: 'failed' }));

    const { insights } = await stats();
    expect(insights.bestDay).toEqual({ date: '2026-11-20', collectedCents: 75000 });
    expect(insights.hourly[12]).toBe(2);
    expect(insights.hourly[13]).toBe(1);
    expect(insights.hourly[8]).toBe(1);
    expect(insights.hourly[10]).toBe(1);
    expect(insights.hourly.reduce((a, b) => a + b, 0)).toBe(5);
    expect(insights.topCustomers).toEqual([
      { name: 'Omer Cohen', collectedCents: 99000, count: 2 },
      { name: 'Dana Levi', collectedCents: 75000, count: 2 },
      { name: 'Noa Bar', collectedCents: 3000, count: 1 },
    ]);
    expect(insights.averageTicketCents).toBe(34000); // (9000 + 3000 + 90000) / 3
    expect(insights.largestPayment).toMatchObject({
      amountCents: 90000,
      customerName: 'Omer Cohen',
    });
    expect(insights.heatmap.find((d) => d.date === '2026-12-05')).toEqual({
      date: '2026-12-05',
      collectedCents: 3000,
      count: 1,
    });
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

  it('lists declines nobody made up for, one per customer', async () => {
    const repo = new PaymentsRepo(redis);
    const failed = { status: 'failed' as const, failureReason: 'Card declined' };
    // Dana: declined, then paid → made up for.
    await repo.save(fakePayment('2026-12-01T10:00:00Z', { customerName: 'Dana', ...failed }));
    await repo.save(fakePayment('2026-12-01T11:00:00Z', { customerName: 'dana ' }));
    // Ben: paid, then declined twice → the latest decline counts once.
    await repo.save(fakePayment('2026-12-02T10:00:00Z', { customerName: 'Ben' }));
    await repo.save(
      fakePayment('2026-12-03T10:00:00Z', { customerName: 'Ben', amountCents: 5000, ...failed }),
    );
    await repo.save(
      fakePayment('2026-12-04T10:00:00Z', { customerName: 'Ben', amountCents: 7000, ...failed }),
    );
    // Avi: declined yesterday, nothing since.
    await repo.save(
      fakePayment('2026-12-05T10:00:00Z', {
        customerName: 'Avi',
        amountCents: 2500,
        method: 'check',
        card: undefined,
        status: 'failed',
      }),
    );
    // Outside the 4-week window.
    await repo.save(fakePayment('2026-10-01T10:00:00Z', { customerName: 'Old', ...failed }));

    const { unpaid } = await stats();
    expect(unpaid.totalCents).toBe(9500);
    expect(unpaid.items.map((i) => [i.customerName, i.amountCents])).toEqual([
      ['Avi', 2500],
      ['Ben', 7000],
    ]);
    expect(unpaid.items[1]).toMatchObject({ method: 'card', failureReason: 'Card declined' });
    expect(unpaid.items[0]!.failureReason).toBeUndefined();
  });

  it('estimates card fees and the take-home over the last 7 days', async () => {
    const repo = new PaymentsRepo(redis);
    await repo.save(fakePayment('2026-12-01T10:00:00Z', { amountCents: 10000 })); // fee 290 + 30
    await repo.save(
      fakePayment('2026-12-02T10:00:00Z', { amountCents: 20000, method: 'check', card: undefined }),
    ); // would have been 580 + 30
    await repo.save(fakePayment('2026-12-03T10:00:00Z', { amountCents: 50000, status: 'failed' }));
    const { fees } = await stats();
    expect(fees).toEqual({ cardFeesCents: 320, checkSavedCents: 610, netCents: 29680 });
  });

  it('learns how a typical day fills up from past days only', async () => {
    const repo = new PaymentsRepo(redis);
    // Five past days: a quarter by 10:00 local, the rest by 16:00 (UTC+2).
    for (const day of ['01', '02', '03', '04', '05']) {
      await repo.save(fakePayment(`2026-12-${day}T08:30:00Z`, { amountCents: 1000 }));
      await repo.save(fakePayment(`2026-12-${day}T14:30:00Z`, { amountCents: 3000 }));
    }
    await repo.save(fakePayment('2026-12-06T05:00:00Z', { amountCents: 99999 })); // today: ignored
    const curve = (await stats()).insights.dayCurve!;
    expect(curve).toHaveLength(24);
    expect(curve[9]).toBe(0);
    expect(curve[10]).toBe(0.25);
    expect(curve[15]).toBe(0.25);
    expect(curve[16]).toBe(1);
    expect(curve[23]).toBe(1);
  });

  it('has no typical day with too little history', async () => {
    const repo = new PaymentsRepo(redis);
    await repo.save(fakePayment('2026-12-05T10:00:00Z'));
    expect((await stats()).insights.dayCurve).toBeNull();
  });
});
