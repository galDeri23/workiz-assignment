import {
  cardFeeCents,
  DAY_CURVE_MIN_DAYS,
  INSIGHTS_DAYS,
  type Insights,
  type Payment,
  type StatsResponse,
  type Unpaid,
} from '@workiz/shared';
import { DateTime } from 'luxon';
import type { PaymentsRepo } from './payments-repo';

/*
 * Computed on read from the last INSIGHTS_DAYS local days (DECISIONS B10): correct for
 * any time zone, and cheap at this scale.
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
  const windowStart = todayStart.minus({ days: INSIGHTS_DAYS - 1 });

  const [all, recent] = await Promise.all([
    repo.listInRange(windowStart.toMillis(), now.getTime()),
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
    insights: computeInsights(ok, okLast7, windowStart, timeZone),
    unpaid: findUnpaid(all),
    fees: computeFees(okLast7),
  };
}

const UNPAID_MAX_ITEMS = 10;

/**
 * Declines nobody followed up on: per customer, the latest failed attempt, kept only if
 * no paid payment from that customer came after it.
 */
export function findUnpaid(payments: Payment[]): StatsResponse['unpaid'] {
  const byCustomer = new Map<string, { lastFailed: Payment | null; lastPaidAt: number }>();
  for (const p of payments) {
    const key = p.customerName.trim().replace(/\s+/g, ' ').toLowerCase();
    const c = byCustomer.get(key) ?? { lastFailed: null, lastPaidAt: -Infinity };
    const at = Date.parse(p.createdAt);
    if (p.status === 'succeeded') c.lastPaidAt = Math.max(c.lastPaidAt, at);
    else if (!c.lastFailed || at > Date.parse(c.lastFailed.createdAt)) c.lastFailed = p;
    byCustomer.set(key, c);
  }

  const items: Unpaid[] = [];
  for (const { lastFailed: f, lastPaidAt } of byCustomer.values()) {
    if (!f || Date.parse(f.createdAt) < lastPaidAt) continue;
    items.push({
      paymentId: f.id,
      customerName: f.customerName,
      amountCents: f.amountCents,
      method: f.method,
      ...(f.failureReason ? { failureReason: f.failureReason } : {}),
      failedAt: f.createdAt,
    });
  }
  items.sort((a, b) => Date.parse(b.failedAt) - Date.parse(a.failedAt));
  return {
    totalCents: items.reduce((s, i) => s + i.amountCents, 0),
    items: items.slice(0, UNPAID_MAX_ITEMS),
  };
}

function computeFees(paid: Payment[]): StatsResponse['fees'] {
  let gross = 0;
  let cardFeesCents = 0;
  let checkSavedCents = 0;
  for (const p of paid) {
    gross += p.amountCents;
    if (p.method === 'card') cardFeesCents += cardFeeCents(p.amountCents);
    else checkSavedCents += cardFeeCents(p.amountCents);
  }
  return { cardFeesCents, checkSavedCents, netCents: gross - cardFeesCents };
}

/** Streak, 4-week heatmap, best day, busy hours, top customers and ticket sizes. */
function computeInsights(
  ok: Payment[],
  okLast7: Payment[],
  windowStart: DateTime,
  timeZone: string,
): Insights {
  const byDay = new Map<string, { collectedCents: number; count: number }>();
  const hourly = Array.from({ length: 24 }, () => 0);
  const byCustomer = new Map<string, { name: string; collectedCents: number; count: number }>();
  const todayDate = windowStart.plus({ days: INSIGHTS_DAYS - 1 }).toISODate();
  const pastDayHours = new Map<string, number[]>();

  for (const p of ok) {
    const at = DateTime.fromISO(p.createdAt, { zone: timeZone });
    const date = at.toISODate() ?? '';
    const day = byDay.get(date) ?? { collectedCents: 0, count: 0 };
    day.collectedCents += p.amountCents;
    day.count++;
    byDay.set(date, day);
    hourly[at.hour]!++;
    if (date !== todayDate) {
      const hours = pastDayHours.get(date) ?? Array.from({ length: 24 }, () => 0);
      hours[at.hour]! += p.amountCents;
      pastDayHours.set(date, hours);
    }
    // Same customer typed with different case or spacing counts once. The list is
    // newest first, so the name shown is the latest spelling.
    const key = p.customerName.trim().toLowerCase();
    const c = byCustomer.get(key) ?? { name: p.customerName, collectedCents: 0, count: 0 };
    c.collectedCents += p.amountCents;
    c.count++;
    byCustomer.set(key, c);
  }

  const heatmap = Array.from({ length: INSIGHTS_DAYS }, (_, i) => {
    const date = windowStart.plus({ days: i }).toISODate() ?? '';
    return { date, ...(byDay.get(date) ?? { collectedCents: 0, count: 0 }) };
  });

  // Today without a payment yet doesn't break the streak: it's still open.
  const streakIncludesToday = heatmap.at(-1)!.count > 0;
  let streakDays = 0;
  for (let i = heatmap.length - (streakIncludesToday ? 1 : 2); i >= 0; i--) {
    if (heatmap[i]!.count === 0) break;
    streakDays++;
  }

  let bestDay: Insights['bestDay'] = null;
  for (const d of heatmap.slice(0, -1)) {
    if (d.collectedCents > (bestDay?.collectedCents ?? 0)) {
      bestDay = { date: d.date, collectedCents: d.collectedCents };
    }
  }

  const topCustomers = [...byCustomer.values()]
    .sort((a, b) => b.collectedCents - a.collectedCents || b.count - a.count)
    .slice(0, 3);

  const total7 = okLast7.reduce((s, p) => s + p.amountCents, 0);
  const largest = okLast7.reduce<Payment | null>(
    (max, p) => (!max || p.amountCents > max.amountCents ? p : max),
    null,
  );

  return {
    dayCurve: dayCurve([...pastDayHours.values()]),
    streakDays,
    streakIncludesToday,
    heatmap,
    bestDay,
    hourly,
    topCustomers,
    averageTicketCents: okLast7.length ? Math.round(total7 / okLast7.length) : null,
    largestPayment: largest && {
      amountCents: largest.amountCents,
      customerName: largest.customerName,
      createdAt: largest.createdAt,
    },
  };
}

/**
 * The typical shape of a day: for each hour, the share of the day's total collected by
 * the end of it. Each day counts equally, so one big day doesn't set the shape.
 */
function dayCurve(days: number[][]): number[] | null {
  if (days.length < DAY_CURVE_MIN_DAYS) return null;
  const curve = Array.from({ length: 24 }, () => 0);
  for (const hours of days) {
    const total = hours.reduce((s, c) => s + c, 0);
    let running = 0;
    hours.forEach((c, h) => {
      running += c;
      curve[h]! += running / total / days.length;
    });
  }
  return curve.map((v) => Math.min(1, Math.round(v * 1000) / 1000));
}
