import type { CustomersResponse } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import { listCustomers } from '../services/customers';
import { PaymentsRepo } from '../services/payments-repo';
import { fakePayment, login, makeApp, redis } from './helpers';

const now = new Date('2026-12-06T12:00:00Z');

describe('listCustomers', () => {
  it('merges names that differ only in case and spacing, keeping the latest spelling', () => {
    const list = listCustomers([
      fakePayment('2026-12-01T10:00:00Z', { customerName: 'dana  levi', amountCents: 1000 }),
      fakePayment('2026-12-03T10:00:00Z', { customerName: 'Dana Levi', amountCents: 2500 }),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Dana Levi', payments: 2, collectedCents: 3500 });
  });

  it('sorts by the latest visit and shows the last paid method without the card number', () => {
    const list = listCustomers([
      fakePayment('2026-12-01T10:00:00Z', { customerName: 'Old Client' }),
      fakePayment('2026-12-05T10:00:00Z', {
        customerName: 'New Client',
        method: 'check',
        card: undefined,
        amountCents: 7700,
      }),
    ]);
    expect(list.map((c) => c.name)).toEqual(['New Client', 'Old Client']);
    expect(list[0]!.lastPaid).toEqual({ amountCents: 7700, method: 'check', label: 'Check' });
    expect(list[1]!.lastPaid?.label).toBe('Visa •••• 4242');
  });

  it('lists customers whose payments all failed, with nothing paid', () => {
    const [c] = listCustomers([
      fakePayment('2026-12-01T10:00:00Z', { customerName: 'Declined Dan', status: 'failed' }),
    ]);
    expect(c).toMatchObject({
      name: 'Declined Dan',
      payments: 0,
      collectedCents: 0,
      lastPaid: null,
    });
  });
});

describe('GET /customers', () => {
  it('needs a login', async () => {
    const app = await makeApp({ now: () => now });
    expect((await app.inject({ method: 'GET', url: '/customers' })).statusCode).toBe(401);
  });

  it('returns the customers from the payment history', async () => {
    const repo = new PaymentsRepo(redis);
    await repo.save(fakePayment('2026-12-02T10:00:00Z', { customerName: 'Emily Chen' }));
    await repo.save(fakePayment('2026-12-04T10:00:00Z', { customerName: 'Sarah Johnson' }));
    const app = await makeApp({ now: () => now });
    const res = await app.inject({
      method: 'GET',
      url: '/customers',
      headers: { authorization: `Bearer ${await login(app)}` },
    });
    expect(res.statusCode).toBe(200);
    const body: CustomersResponse = res.json();
    expect(body.items.map((c) => c.name)).toEqual(['Sarah Johnson', 'Emily Chen']);
  });
});
