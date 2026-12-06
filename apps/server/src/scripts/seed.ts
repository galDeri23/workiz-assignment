/**
 * Fills Redis with ~3 weeks of realistic demo payments so Home and Reports
 * aren't empty on first launch.
 *
 *   npm run seed -w @workiz/server -- [--reset] [--tz=America/New_York] [--days=21]
 *
 * --reset deletes existing payments first. Uses REDIS_URL like the server.
 */
import { randomUUID } from 'node:crypto';
import type { CardBrand, Payment } from '@workiz/shared';
import { DateTime } from 'luxon';
import { createRedis } from '../redis';
import { PaymentsRepo } from '../services/payments-repo';

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  }),
);
const tz = args.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
const days = Number(args.days ?? 21);

const CUSTOMERS = [
  'Acme Plumbing',
  'Dana Levi',
  'Michael Brown',
  'Sarah Johnson',
  'Green Valley HOA',
  'Carlos Martinez',
  'Emily Chen',
  'Oak Street Dental',
  "Patrick O'Neil",
  'Rachel Cohen',
  'Sunrise Apartments',
  'David Kim',
  'Lisa Anderson',
  'Mountain View Café',
  'James Wilson',
];
const CARDS: { brand: CardBrand; last4: string }[] = [
  { brand: 'visa', last4: '4242' },
  { brand: 'mastercard', last4: '4444' },
  { brand: 'amex', last4: '0005' },
  { brand: 'discover', last4: '1117' },
];
const ROUTING = ['021000021', '061000052', '122105155', '322271627'];
const FAILURES = {
  card: 'Card declined by the issuer',
  check: 'Check returned: insufficient funds',
};

const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
const between = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

function makePayment(at: DateTime): Payment {
  const method = Math.random() < 0.75 ? 'card' : 'check';
  const failed = Math.random() < 0.07;
  // Mostly $80–$600 service calls, sometimes a bigger job.
  const dollars = Math.random() < 0.15 ? between(800, 2400) : between(80, 600);
  const base = {
    id: randomUUID(),
    amountCents: dollars * 100 + pick([0, 0, 0, 50, 99]),
    currency: 'USD' as const,
    customerName: pick(CUSTOMERS),
    status: failed ? ('failed' as const) : ('succeeded' as const),
    ...(failed ? { failureReason: FAILURES[method] } : {}),
    createdAt: at.toUTC().toISO()!,
  };
  return method === 'card'
    ? {
        ...base,
        method,
        card: { ...pick(CARDS), expMonth: between(1, 12), expYear: between(2027, 2031) },
      }
    : {
        ...base,
        method,
        check: {
          routingNumber: pick(ROUTING),
          accountLast4: String(between(1000, 9999)),
          checkNumber: String(between(1001, 1999)),
        },
      };
}

const redis = createRedis(process.env.REDIS_URL ?? 'redis://localhost:6379');
const repo = new PaymentsRepo(redis);

if (args.reset === 'true') {
  const keys = await redis.keys('payment:*');
  if (keys.length) await redis.del(...keys);
  await redis.del('payments:by_time');
  console.log(`Deleted ${keys.length} payments`);
}

const now = DateTime.now().setZone(tz);
let count = 0;
for (let d = days - 1; d >= 0; d--) {
  const day = now.minus({ days: d }).startOf('day');
  const perDay = day.weekday === 7 ? between(0, 2) : between(3, 8); // quieter Sundays
  for (let i = 0; i < perDay; i++) {
    const at = day.plus({ hours: between(8, 18), minutes: between(0, 59) });
    if (at > now) continue;
    await repo.save(makePayment(at));
    count++;
  }
}
console.log(`Seeded ${count} payments over ${days} days (time zone ${tz})`);
redis.disconnect();
