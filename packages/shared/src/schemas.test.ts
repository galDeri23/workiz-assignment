import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  CardDetailsSchema,
  CheckDetailsSchema,
  CreatePaymentRequestSchema,
  issuesToFieldErrors,
  LoginRequestSchema,
} from './schemas';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 6));
});
afterEach(() => {
  vi.useRealTimers();
});

const card = {
  number: '4242 4242 4242 4242',
  expiry: '08/29',
  cvv: '123',
  cardholderName: '  jane   doe ',
};

const check = { routingNumber: '021000021', accountNumber: '000123456789', checkNumber: '1001' };

function fieldErrors(schema: z.ZodType, value: unknown) {
  const r = schema.safeParse(value);
  return r.success ? {} : issuesToFieldErrors(r.error);
}

describe('CardDetailsSchema', () => {
  it('normalizes a valid card', () => {
    expect(CardDetailsSchema.parse(card)).toEqual({
      number: '4242424242424242',
      expiry: '08/29',
      cvv: '123',
      cardholderName: 'jane doe',
    });
  });

  it('requires a 4-digit CVV for Amex', () => {
    const amex = { ...card, number: '378282246310005' };
    expect(fieldErrors(CardDetailsSchema, amex)).toEqual({ cvv: 'CVV must be 4 digits' });
    expect(CardDetailsSchema.safeParse({ ...amex, cvv: '1234' }).success).toBe(true);
  });

  it('reports each bad field with its own message', () => {
    const errors = fieldErrors(CardDetailsSchema, {
      number: '4242424242424241',
      expiry: '11/26',
      cvv: '12',
      cardholderName: 'J',
    });
    expect(errors.number).toBe('Card number is not valid');
    expect(errors.expiry).toBe('This card has expired');
    expect(errors.cardholderName).toMatch(/Name on card/);
  });
});

describe('CheckDetailsSchema', () => {
  it('accepts a valid check', () => {
    expect(CheckDetailsSchema.parse(check)).toEqual(check);
  });
  it('rejects a routing number with a bad checksum', () => {
    expect(fieldErrors(CheckDetailsSchema, { ...check, routingNumber: '021000022' })).toEqual({
      routingNumber: 'Routing number is not valid',
    });
  });
});

describe('CreatePaymentRequestSchema', () => {
  it('accepts a card payment', () => {
    const r = CreatePaymentRequestSchema.parse({
      method: 'card',
      amountCents: 12550,
      customerName: 'Acme Plumbing',
      card,
    });
    expect(r.method).toBe('card');
  });

  it('accepts a check payment', () => {
    const r = CreatePaymentRequestSchema.safeParse({
      method: 'check',
      amountCents: 100,
      customerName: 'Dana Levi',
      check,
    });
    expect(r.success).toBe(true);
  });

  it('rejects bad amounts', () => {
    const base = { method: 'check', customerName: 'Dana Levi', check };
    for (const amountCents of [0, -100, 12.5, 100_000_01, '100']) {
      expect(CreatePaymentRequestSchema.safeParse({ ...base, amountCents }).success).toBe(false);
    }
  });

  it('rejects a card payment without card details', () => {
    const errors = fieldErrors(CreatePaymentRequestSchema, {
      method: 'card',
      amountCents: 100,
      customerName: 'Dana Levi',
      check,
    });
    expect(Object.keys(errors)).toContain('card');
  });

  it('rejects an unknown method', () => {
    expect(
      CreatePaymentRequestSchema.safeParse({
        method: 'cash',
        amountCents: 100,
        customerName: 'Dana',
      }).success,
    ).toBe(false);
  });
});

describe('LoginRequestSchema', () => {
  it('requires both fields', () => {
    expect(fieldErrors(LoginRequestSchema, { username: ' ', password: '' })).toEqual({
      username: 'Enter your username',
      password: 'Enter your password',
    });
  });
});
