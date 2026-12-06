import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cardPayment, checkPayment, login, makeApp, redis, type TestApp } from './helpers';

async function pay(app: TestApp, token: string, payload: object, key: string = randomUUID()) {
  return app.inject({
    method: 'POST',
    url: '/payments',
    headers: { authorization: `Bearer ${token}`, 'idempotency-key': key },
    payload,
  });
}

async function allRedisValues(): Promise<string> {
  const keys = await redis.keys('*');
  const values = await Promise.all(
    keys.map(async (k) =>
      (await redis.type(k)) === 'string'
        ? redis.get(k)
        : JSON.stringify(await redis.zrange(k, 0, -1)),
    ),
  );
  return keys.join('\n') + '\n' + values.join('\n');
}

describe('POST /payments', () => {
  it('creates a card payment and stores only brand, last 4 and expiry', async () => {
    const app = await makeApp();
    const token = await login(app);
    const res = await pay(app, token, cardPayment());
    expect(res.statusCode).toBe(201);
    const payment = res.json();
    expect(payment).toMatchObject({
      amountCents: 12550,
      currency: 'USD',
      customerName: 'Acme Plumbing',
      method: 'card',
      status: 'succeeded',
      card: { brand: 'visa', last4: '4242', expMonth: 8, expYear: 2030 },
    });
    expect(JSON.stringify(payment)).not.toContain('4242424242424242');

    const stored = await allRedisValues();
    expect(stored).not.toContain('4242424242424242');
    expect(stored).not.toContain('"cvv"');
    expect(stored).not.toContain('JANE DOE');
  });

  it('creates a check payment', async () => {
    const app = await makeApp();
    const res = await pay(app, await login(app), checkPayment());
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      method: 'check',
      status: 'succeeded',
      check: { routingNumber: '021000021', accountLast4: '6789', checkNumber: '1001' },
    });
  });

  it('declines amounts ending in .13 and stores them as failed', async () => {
    const app = await makeApp();
    const token = await login(app);
    const card = await pay(app, token, cardPayment({ amountCents: 5013 }));
    expect(card.json()).toMatchObject({
      status: 'failed',
      failureReason: 'Card declined by the issuer',
    });
    const check = await pay(app, token, checkPayment({ amountCents: 113 }));
    expect(check.json()).toMatchObject({ status: 'failed' });
  });

  it("declines Stripe's generic-decline test card", async () => {
    const app = await makeApp();
    const res = await pay(
      app,
      await login(app),
      cardPayment({
        card: {
          number: '4000000000000002',
          expiry: '08/30',
          cvv: '123',
          cardholderName: 'JANE DOE',
        },
      } as never),
    );
    expect(res.json().status).toBe('failed');
  });

  it('re-validates every field on the server', async () => {
    const app = await makeApp();
    const res = await pay(
      app,
      await login(app),
      cardPayment({
        amountCents: 0,
        customerName: 'J',
        card: { number: '4242424242424241', expiry: '01/20', cvv: '1', cardholderName: '' },
      } as never),
    );
    expect(res.statusCode).toBe(400);
    expect(res.json().error.fields).toMatchObject({
      amountCents: expect.any(String),
      customerName: expect.any(String),
      'card.number': 'Card number is not valid',
      'card.expiry': 'This card has expired',
    });
    expect(await redis.dbsize()).toBe(0);
  });

  it('requires an Idempotency-Key', async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: 'POST',
      url: '/payments',
      headers: { authorization: `Bearer ${await login(app)}` },
      payload: cardPayment(),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('idempotency_key_required');
  });

  it('rejects malformed JSON with the error shape', async () => {
    const app = await makeApp();
    const res = await app.inject({
      method: 'POST',
      url: '/payments',
      headers: {
        authorization: `Bearer ${await login(app)}`,
        'idempotency-key': randomUUID(),
        'content-type': 'application/json',
      },
      payload: '{"amountCents":',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('invalid_json');
  });
});

describe('idempotency', () => {
  it('a retry with the same key returns the original payment and creates nothing new', async () => {
    const app = await makeApp();
    const token = await login(app);
    const key = randomUUID();
    const first = await pay(app, token, cardPayment(), key);
    const retry = await pay(app, token, cardPayment(), key);
    expect(retry.statusCode).toBe(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(retry.json().id).toBe(first.json().id);
    expect(await redis.zcard('payments:by_time')).toBe(1);
  });

  it('treats formatting differences as the same request', async () => {
    const app = await makeApp();
    const token = await login(app);
    const key = randomUUID();
    const first = await pay(app, token, cardPayment(), key);
    const retry = await pay(
      app,
      token,
      cardPayment({
        customerName: '  Acme   Plumbing ',
        card: {
          number: '4242424242424242',
          expiry: '08/30',
          cvv: '123',
          cardholderName: 'JANE DOE',
        },
      } as never),
      key,
    );
    expect(retry.json().id).toBe(first.json().id);
  });

  it('rejects the same key with a different body (422)', async () => {
    const app = await makeApp();
    const token = await login(app);
    const key = randomUUID();
    await pay(app, token, cardPayment(), key);
    const res = await pay(app, token, cardPayment({ amountCents: 99900 }), key);
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('idempotency_key_reused');
    expect(await redis.zcard('payments:by_time')).toBe(1);
  });

  it('a concurrent duplicate gets 409 while the first is still processing', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const app = await makeApp({
      config: { ...(await import('./helpers')).testConfig, SIMULATE_FAILURES: true },
      random: () => 0.5, // no transient failure
      sleep: () => gate,
    });
    const token = await login(app);
    const key = randomUUID();

    const first = pay(app, token, cardPayment(), key);
    await new Promise((r) => setTimeout(r, 50));
    const second = await pay(app, token, cardPayment(), key);
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('request_in_progress');

    release();
    expect((await first).statusCode).toBe(201);
    expect(await redis.zcard('payments:by_time')).toBe(1);
  });

  it('after a transient 503 the retry with the same key succeeds, once', async () => {
    const rolls = [0.5, 0.05, 0.5, 0.5]; // latency, fail | latency, succeed
    const app = await makeApp({
      config: { ...(await import('./helpers')).testConfig, SIMULATE_FAILURES: true },
      random: () => rolls.shift() ?? 0.5,
      sleep: async () => {},
    });
    const token = await login(app);
    const key = randomUUID();

    const failed = await pay(app, token, cardPayment(), key);
    expect(failed.statusCode).toBe(503);
    expect(failed.headers['retry-after']).toBe('1');
    expect(await redis.zcard('payments:by_time')).toBe(0);

    const retry = await pay(app, token, cardPayment(), key);
    expect(retry.statusCode).toBe(201);
    expect(await redis.zcard('payments:by_time')).toBe(1);
  });
});
