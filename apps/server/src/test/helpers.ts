import type { CreatePaymentRequestInput, Payment } from '@workiz/shared';
import { Redis } from 'ioredis';
import { afterAll, beforeEach } from 'vitest';
import { buildApp } from '../app';
import { loadConfig } from '../config';
import type { AppDeps } from '../deps';

/** Tests use a real Redis on DB 15, flushed before each test (`npm run redis:up`). */
const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15';

export const redis = new Redis(TEST_REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });

beforeEach(async () => {
  await redis.flushdb();
});
afterAll(() => {
  redis.disconnect();
});

export const testConfig = loadConfig({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  SIMULATE_FAILURES: 'false',
  DEMO_EMAIL: 'tech@workiz.com',
  DEMO_PASSWORD: 'secret-pass',
  JWT_SECRET: 'test-secret-at-least-16',
});

export async function makeApp(overrides: Partial<AppDeps> = {}) {
  return buildApp({ config: testConfig, redis, ...overrides });
}

export type TestApp = Awaited<ReturnType<typeof makeApp>>;

export async function login(app: TestApp): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/login',
    payload: { email: 'tech@workiz.com', password: 'secret-pass' },
  });
  return (res.json() as { token: string }).token;
}

export const cardPayment = (over: Partial<CreatePaymentRequestInput> = {}) =>
  ({
    method: 'card',
    amountCents: 12550,
    customerName: 'Acme Plumbing',
    card: {
      number: '4242 4242 4242 4242',
      expiry: '08/30',
      cvv: '123',
      cardholderName: 'JANE DOE',
    },
    ...over,
  }) as CreatePaymentRequestInput;

export const checkPayment = (over: Partial<CreatePaymentRequestInput> = {}) =>
  ({
    method: 'check',
    amountCents: 40000,
    customerName: 'Dana Levi',
    check: { routingNumber: '021000021', accountNumber: '000123456789', checkNumber: '1001' },
    ...over,
  }) as CreatePaymentRequestInput;

let seq = 0;
/** A stored payment for list/stats tests, written straight to Redis. */
export function fakePayment(createdAt: string, over: Partial<Payment> = {}): Payment {
  seq++;
  return {
    id: `p-${String(seq).padStart(4, '0')}`,
    amountCents: 10000,
    currency: 'USD',
    customerName: 'Test Customer',
    method: 'card',
    status: 'succeeded',
    createdAt: new Date(createdAt).toISOString(),
    card: { brand: 'visa', last4: '4242', expMonth: 8, expYear: 2030 },
    ...over,
  };
}
