/** Pure helpers for the Add Payment flow. No React, so they can be unit tested. */

/** Digits only, as typed or pasted. */
export function onlyDigits(text: string): string {
  return text.replace(/\D/g, '');
}

/**
 * Formats expiry input as the user types: "0" → "0", "08" → "08/", "082" → "08/2", "0829" → "08/29".
 * A first digit above 1 is padded ("9" → "09/"), since no month starts with it.
 */
export function formatExpiryInput(text: string, previous = ''): string {
  let d = onlyDigits(text).slice(0, 4);
  // Deleting the slash also deletes the month's last digit, so backspace feels natural.
  if (previous.endsWith('/') && text.length < previous.length) d = d.slice(0, 1);
  if (d.length === 1 && Number(d) > 1) d = `0${d}`;
  if (d.length < 2) return d;
  if (d.length === 2) return text.length < previous.length ? d : `${d}/`;
  return `${d.slice(0, 2)}/${d.slice(2)}`;
}

/** Keeps a user-typed amount to digits and one dot with at most 2 decimals. */
export function sanitizeAmountInput(text: string): string {
  const cleaned = text.replace(/,/g, '.').replace(/[^\d.]/g, '');
  const [whole = '', ...rest] = cleaned.split('.');
  if (rest.length === 0) return whole.replace(/^0+(?=\d)/, '');
  return `${whole.replace(/^0+(?=\d)/, '') || '0'}.${rest.join('').slice(0, 2)}`;
}

export interface RetryableError {
  retryable: boolean;
  retryAfterMs?: number;
}

/** How long to wait before retry number `attempt` (1-based), or null to give up. */
export function retryDelay(
  err: RetryableError,
  attempt: number,
  maxAttempts: number,
): number | null {
  if (!err.retryable || attempt >= maxAttempts) return null;
  return err.retryAfterMs ?? Math.min(4000, 500 * 2 ** (attempt - 1));
}

/**
 * Runs `send` until it succeeds or fails for good. The caller passes the same
 * Idempotency-Key on every attempt, so a retry can never charge twice (DECISIONS B4).
 */
export async function withRetries<T>(
  send: () => Promise<T>,
  opts: {
    maxAttempts?: number;
    onRetry?: (attempt: number, err: unknown) => void;
    sleep?: (ms: number) => Promise<void>;
    isRetryable: (err: unknown) => RetryableError | null;
  },
): Promise<T> {
  const max = opts.maxAttempts ?? 4;
  const sleep = opts.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  for (let attempt = 1; ; attempt++) {
    try {
      return await send();
    } catch (err) {
      const info = opts.isRetryable(err);
      const delay = info ? retryDelay(info, attempt, max) : null;
      if (delay === null) throw err;
      opts.onRetry?.(attempt, err);
      await sleep(delay);
    }
  }
}
