import { describe, expect, it, vi } from 'vitest';
import {
  formatExpiryInput,
  onlyDigits,
  retryDelay,
  sanitizeAmountInput,
  withRetries,
} from './payment-flow';

describe('onlyDigits', () => {
  it('strips everything but digits', () => expect(onlyDigits('4242 4242-42a')).toBe('4242424242'));
});

describe('formatExpiryInput', () => {
  it.each([
    ['0', '', '0'],
    ['08', '0', '08/'],
    ['08/2', '08/', '08/2'],
    ['08/29', '08/2', '08/29'],
    ['0829', '', '08/29'],
    ['08/299', '08/29', '08/29'],
    ['9', '', '09/'],
    ['1', '', '1'],
  ])('%j (was %j) → %j', (text, prev, out) => expect(formatExpiryInput(text, prev)).toBe(out));

  it('backspace over the slash removes the month digit too', () => {
    expect(formatExpiryInput('08', '08/')).toBe('0');
  });
});

describe('sanitizeAmountInput', () => {
  it.each([
    ['12', '12'],
    ['12.5', '12.5'],
    ['12.567', '12.56'],
    ['12,50', '12.50'],
    ['$1a2', '12'],
    ['007', '7'],
    ['.5', '0.5'],
    ['1.2.3', '1.23'],
  ])('%j → %j', (text, out) => expect(sanitizeAmountInput(text)).toBe(out));
});

describe('retryDelay', () => {
  it('backs off exponentially and honors Retry-After', () => {
    expect(retryDelay({ retryable: true }, 1, 4)).toBe(500);
    expect(retryDelay({ retryable: true }, 3, 4)).toBe(2000);
    expect(retryDelay({ retryable: true, retryAfterMs: 1000 }, 1, 4)).toBe(1000);
  });
  it('gives up on non-retryable errors and after the last attempt', () => {
    expect(retryDelay({ retryable: false }, 1, 4)).toBeNull();
    expect(retryDelay({ retryable: true }, 4, 4)).toBeNull();
  });
});

describe('withRetries', () => {
  const retryable = (err: unknown) => err as { retryable: boolean };
  const sleep = async () => {};

  it('retries transient failures and returns the first success', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce({ retryable: true })
      .mockRejectedValueOnce({ retryable: true })
      .mockResolvedValue('ok');
    const onRetry = vi.fn();
    await expect(withRetries(send, { isRetryable: retryable, sleep, onRetry })).resolves.toBe('ok');
    expect(send).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenCalledTimes(2);
  });

  it('does not retry a permanent failure', async () => {
    const send = vi.fn().mockRejectedValue({ retryable: false, code: 'validation_error' });
    await expect(withRetries(send, { isRetryable: retryable, sleep })).rejects.toMatchObject({
      code: 'validation_error',
    });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('stops after maxAttempts', async () => {
    const send = vi.fn().mockRejectedValue({ retryable: true });
    await expect(
      withRetries(send, { isRetryable: retryable, sleep, maxAttempts: 3 }),
    ).rejects.toBeTruthy();
    expect(send).toHaveBeenCalledTimes(3);
  });
});
