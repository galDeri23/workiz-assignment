import type { Payment } from '@workiz/shared';
import { describe, expect, it } from 'vitest';
import {
  formatCentsCompact,
  formatPaymentTime,
  formatUpdatedAgo,
  methodDetail,
  shortId,
} from './format';

describe('formatCentsCompact', () => {
  it.each([
    [0, '$0'],
    [8_450, '$85'],
    [99_900, '$999'],
    [120_000, '$1.2k'],
    [300_000, '$3k'],
    [1_550_000, '$16k'],
  ])('%i → %s', (cents, out) => expect(formatCentsCompact(cents)).toBe(out));
});

describe('formatPaymentTime', () => {
  const now = new Date(2026, 11, 6, 15, 0);
  it('labels today and yesterday', () => {
    expect(formatPaymentTime(new Date(2026, 11, 6, 9, 5).toISOString(), now)).toBe('Today, 09:05');
    expect(formatPaymentTime(new Date(2026, 11, 5, 23, 59).toISOString(), now)).toBe(
      'Yesterday, 23:59',
    );
  });
  it('shows the date for older payments', () => {
    expect(formatPaymentTime(new Date(2026, 11, 3, 11, 0).toISOString(), now)).toBe('Dec 3, 11:00');
  });
});

describe('formatUpdatedAgo', () => {
  it('rounds to friendly units', () => {
    expect(formatUpdatedAgo(0, 10_000)).toBe('Updated just now');
    expect(formatUpdatedAgo(0, 3 * 60_000)).toBe('Updated 3 min ago');
    expect(formatUpdatedAgo(0, 2 * 3_600_000)).toBe('Updated 2 h ago');
  });
});

describe('payment labels', () => {
  const base = {
    id: 'ade3f384-fe35-4e08',
    amountCents: 100,
    currency: 'USD',
    customerName: 'X',
    status: 'succeeded',
    createdAt: '2026-12-06T10:00:00.000Z',
  } as const;

  it('shortens ids', () => expect(shortId(base.id)).toBe('ADE3F3'));

  it('describes the method', () => {
    const card = {
      ...base,
      method: 'card',
      card: { brand: 'visa', last4: '4242', expMonth: 1, expYear: 2030 },
    };
    expect(methodDetail(card as Payment)).toBe('Visa •••• 4242');
    const check = {
      ...base,
      method: 'check',
      check: { routingNumber: '021000021', accountLast4: '6789', checkNumber: '1001' },
    };
    expect(methodDetail(check as Payment)).toBe('Check #1001');
  });
});
