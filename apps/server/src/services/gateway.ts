import {
  cardLast4,
  detectCardBrand,
  parseExpiry,
  type CreatePaymentRequest,
  type Payment,
} from '@workiz/shared';

/*
 * Simulated payment processor (DECISIONS B6). Nothing is charged: there is no
 * real processor behind this. Declines are deterministic so they can be demoed.
 */

/** Stripe's public "generic decline" test card. */
export const DECLINED_TEST_CARD = '4000000000000002';

export function decide(req: CreatePaymentRequest): { failureReason?: string } {
  if (req.amountCents % 100 === 13) {
    return {
      failureReason:
        req.method === 'card'
          ? 'Card declined by the issuer'
          : 'Check returned: insufficient funds',
    };
  }
  if (req.method === 'card' && req.card.number === DECLINED_TEST_CARD) {
    return { failureReason: 'Card declined by the issuer' };
  }
  return {};
}

/** Builds the stored record. The full card number and the CVV are dropped here (DECISIONS B5). */
export function toPayment(
  req: CreatePaymentRequest,
  id: string,
  createdAt: Date,
  failureReason?: string,
): Payment {
  const base = {
    id,
    amountCents: req.amountCents,
    currency: 'USD' as const,
    customerName: req.customerName,
    status: failureReason ? ('failed' as const) : ('succeeded' as const),
    ...(failureReason ? { failureReason } : {}),
    createdAt: createdAt.toISOString(),
  };
  if (req.method === 'card') {
    const brand = detectCardBrand(req.card.number);
    const exp = parseExpiry(req.card.expiry);
    if (!brand || !exp) throw new Error('card passed validation but could not be parsed');
    return {
      ...base,
      method: 'card',
      card: {
        brand,
        last4: cardLast4(req.card.number),
        expMonth: exp.month,
        expYear: exp.year,
      },
    };
  }
  return {
    ...base,
    method: 'check',
    check: {
      routingNumber: req.check.routingNumber,
      accountLast4: req.check.accountNumber.slice(-4),
      checkNumber: req.check.checkNumber,
    },
  };
}
