import { describe, expect, it } from 'vitest';
import { PaymentsRepo } from '../services/payments-repo';
import { fakePayment, login, makeApp, redis, type TestApp } from './helpers';

async function list(app: TestApp, token: string, query = '') {
  return app.inject({
    method: 'GET',
    url: `/payments${query}`,
    headers: { authorization: `Bearer ${token}` },
  });
}

describe('GET /payments', () => {
  const now = new Date('2026-12-06T12:00:00Z');

  async function seed() {
    const repo = new PaymentsRepo(redis);
    const items = [
      fakePayment('2026-12-01T10:00:00Z', { amountCents: 1000 }),
      fakePayment('2026-12-02T10:00:00Z', { amountCents: 2000, method: 'check', card: undefined }),
      fakePayment('2026-12-03T10:00:00Z', { amountCents: 3000, status: 'failed' }),
      fakePayment('2026-12-04T10:00:00Z', { amountCents: 4000 }),
      fakePayment('2026-12-05T10:00:00Z', { amountCents: 5000, method: 'check', card: undefined }),
    ];
    for (const p of items) await repo.save(p);
    return items;
  }

  it('lists newest first with a summary', async () => {
    const app = await makeApp({ now: () => now });
    const items = await seed();
    const res = await list(app, await login(app));
    const body = res.json();
    expect(body.items.map((p: { id: string }) => p.id)).toEqual(items.map((p) => p.id).reverse());
    expect(body.summary).toEqual({
      count: 5,
      succeededCount: 4,
      failedCount: 1,
      collectedCents: 12000,
    });
    expect(body.nextCursor).toBeNull();
  });

  it('filters by date range, method and status', async () => {
    const app = await makeApp({ now: () => now });
    await seed();
    const token = await login(app);
    const range = await list(
      app,
      token,
      '?from=2026-12-02T00:00:00Z&to=2026-12-04T23:59:59Z&method=card',
    );
    expect(range.json().items.map((p: { amountCents: number }) => p.amountCents)).toEqual([
      4000, 3000,
    ]);

    const failed = await list(app, token, '?status=failed');
    expect(failed.json().summary).toMatchObject({ count: 1, collectedCents: 0 });
  });

  it('paginates with a cursor that survives new payments', async () => {
    const app = await makeApp({ now: () => now });
    const items = await seed();
    const token = await login(app);
    const page1 = (await list(app, token, '?limit=2')).json();
    expect(page1.items).toHaveLength(2);

    await new PaymentsRepo(redis).save(fakePayment('2026-12-05T11:00:00Z'));

    const page2 = (await list(app, token, `?limit=2&cursor=${page1.nextCursor}`)).json();
    expect(page2.items.map((p: { id: string }) => p.id)).toEqual([items[2]!.id, items[1]!.id]);
    const page3 = (await list(app, token, `?limit=2&cursor=${page2.nextCursor}`)).json();
    expect(page3.items.map((p: { id: string }) => p.id)).toEqual([items[0]!.id]);
    expect(page3.nextCursor).toBeNull();
  });

  it('rejects bad queries', async () => {
    const app = await makeApp({ now: () => now });
    const token = await login(app);
    expect((await list(app, token, '?method=cash')).statusCode).toBe(400);
    expect((await list(app, token, '?cursor=garbage')).statusCode).toBe(400);
  });

  it('GET /payments/:id returns one payment or 404', async () => {
    const app = await makeApp({ now: () => now });
    const [first] = await seed();
    const token = await login(app);
    const ok = await app.inject({
      method: 'GET',
      url: `/payments/${first!.id}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(ok.json().id).toBe(first!.id);
    const missing = await app.inject({
      method: 'GET',
      url: '/payments/nope',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(missing.statusCode).toBe(404);
  });
});
