import type { Customer, Payment } from '@workiz/shared';

/** Same customer whatever the case or spacing: "dana  levi" = "Dana Levi". */
export const customerKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

const BRAND_LABEL: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'Amex',
  discover: 'Discover',
};

function methodLabel(p: Payment): string {
  if (p.method === 'check') return 'Check';
  return p.card ? `${BRAND_LABEL[p.card.brand] ?? p.card.brand} •••• ${p.card.last4}` : 'Card';
}

/**
 * Customers from the payment history, most recent first. The name shown is the
 * one used on their latest payment.
 */
export function listCustomers(payments: readonly Payment[]): Customer[] {
  const byKey = new Map<string, Customer & { lastSeenMs: number; lastPaidMs: number }>();
  for (const p of payments) {
    const key = customerKey(p.customerName);
    if (!key) continue;
    const at = Date.parse(p.createdAt);
    let c = byKey.get(key);
    if (!c) {
      c = {
        name: p.customerName.trim(),
        payments: 0,
        collectedCents: 0,
        lastSeenAt: p.createdAt,
        lastSeenMs: at,
        lastPaid: null,
        lastPaidMs: -Infinity,
      };
      byKey.set(key, c);
    }
    if (at > c.lastSeenMs) {
      c.lastSeenMs = at;
      c.lastSeenAt = p.createdAt;
      c.name = p.customerName.trim();
    }
    if (p.status === 'succeeded') {
      c.payments += 1;
      c.collectedCents += p.amountCents;
      if (at > c.lastPaidMs) {
        c.lastPaidMs = at;
        c.lastPaid = { amountCents: p.amountCents, method: p.method, label: methodLabel(p) };
      }
    }
  }
  return [...byKey.values()]
    .sort((a, b) => b.lastSeenMs - a.lastSeenMs)
    .map(({ lastSeenMs: _s, lastPaidMs: _p, ...c }) => c);
}
