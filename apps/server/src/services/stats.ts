import type { Payment, StatsResponse } from '@workiz/shared';
import { DateTime } from 'luxon';
import type { PaymentsRepo } from './payments-repo';

/*
 * Computed on read from the last 14 local days (DECISIONS B10): correct for any
 * time zone, and cheap at this scale.
 */
export async function computeStats(
  repo: PaymentsRepo,
  now: Date,
  timeZone: string,
  dailyGoalCents: number,
): Promise<StatsResponse> {
  const nowZ = DateTime.fromJSDate(now, { zone: timeZone });
  const todayStart = nowZ.startOf('day');
  const last7Start = todayStart.minus({ days: 6 });
  const prev7Start = todayStart.minus({ days: 13 });

  const [all, recent] = await Promise.all([
    repo.listInRange(prev7Start.toMillis(), now.getTime()),
    repo.latest(5),
  ]);
  const ok = all.filter((p) => p.status === 'succeeded');

  const sumBetween = (from: DateTime, to: DateTime, list: Payment[] = ok) => {
    const [a, b] = [from.toMillis(), to.toMillis()];
    let cents = 0;
    let count = 0;
    for (const p of list) {
      const t = Date.parse(p.createdAt);
      if (t >= a && t < b) {
        cents += p.amountCents;
        count++;
      }
    }
    return { cents, count };
  };

  const end = nowZ.plus({ milliseconds: 1 }); // include payments made at `now`
  const today = sumBetween(todayStart, end);
  const yesterdaySoFar = sumBetween(todayStart.minus({ days: 1 }), end.minus({ days: 1 }));
  const last7 = sumBetween(last7Start, end);
  const prev7 = sumBetween(prev7Start, last7Start);

  const daily = Array.from({ length: 7 }, (_, i) => {
    const day = last7Start.plus({ days: i });
    return {
      date: day.toISODate() ?? '',
      collectedCents: sumBetween(day, day.plus({ days: 1 })).cents,
    };
  });

  const inLast7 = all.filter((p) => Date.parse(p.createdAt) >= last7Start.toMillis());
  const okLast7 = inLast7.filter((p) => p.status === 'succeeded');
  const sumMethod = (m: Payment['method']) =>
    okLast7.filter((p) => p.method === m).reduce((s, p) => s + p.amountCents, 0);

  return {
    timeZone,
    today: {
      collectedCents: today.cents,
      count: today.count,
      previousCollectedCents: yesterdaySoFar.cents,
    },
    last7Days: {
      collectedCents: last7.cents,
      count: last7.count,
      previousCollectedCents: prev7.cents,
    },
    daily,
    dailyGoalCents,
    methodSplit: { cardCents: sumMethod('card'), checkCents: sumMethod('check') },
    successRate: inLast7.length === 0 ? null : okLast7.length / inLast7.length,
    recent,
  };
}
