import { createHmac } from 'node:crypto';
import type { ChainableCommander, Redis } from 'ioredis';
import { stableStringify } from '../lib/stable-json';

/*
 * idem:{subject}:{key}  STRING JSON  (DECISIONS B4)
 * "processing" lives briefly so a crashed request doesn't block its key for a day;
 * "completed" keeps the original response for 24 hours.
 */
const PROCESSING_TTL_S = 60;
const COMPLETED_TTL_S = 24 * 60 * 60;

type IdemRecord =
  | { state: 'processing'; fingerprint: string }
  | { state: 'completed'; fingerprint: string; statusCode: number; body: unknown };

export type BeginResult =
  | { kind: 'new' }
  | { kind: 'in_progress' }
  | { kind: 'mismatch' }
  | { kind: 'replay'; statusCode: number; body: unknown };

export class Idempotency {
  constructor(
    private readonly redis: Redis,
    private readonly secret: string,
  ) {}

  /**
   * Keyed hash of the request. Keyed (HMAC) because the body contains card data,
   * and a plain hash of a card number can be brute-forced.
   */
  fingerprint(body: unknown): string {
    return createHmac('sha256', this.secret).update(stableStringify(body)).digest('hex');
  }

  async begin(subject: string, key: string, fingerprint: string): Promise<BeginResult> {
    const k = this.key(subject, key);
    const record: IdemRecord = { state: 'processing', fingerprint };
    for (let attempt = 0; attempt < 3; attempt++) {
      const created = await this.redis.set(k, JSON.stringify(record), 'EX', PROCESSING_TTL_S, 'NX');
      if (created) return { kind: 'new' };
      const raw = await this.redis.get(k);
      if (!raw) continue; // expired between SET and GET: try again
      const existing = JSON.parse(raw) as IdemRecord;
      if (existing.fingerprint !== fingerprint) return { kind: 'mismatch' };
      if (existing.state === 'processing') return { kind: 'in_progress' };
      return { kind: 'replay', statusCode: existing.statusCode, body: existing.body };
    }
    return { kind: 'in_progress' };
  }

  /** Frees the key after a retryable failure, so the client's retry can run. */
  async release(subject: string, key: string): Promise<void> {
    await this.redis.del(this.key(subject, key));
  }

  addCompleteToMulti(
    multi: ChainableCommander,
    subject: string,
    key: string,
    fingerprint: string,
    statusCode: number,
    body: unknown,
  ): ChainableCommander {
    const record: IdemRecord = { state: 'completed', fingerprint, statusCode, body };
    return multi.set(this.key(subject, key), JSON.stringify(record), 'EX', COMPLETED_TTL_S);
  }

  private key(subject: string, key: string) {
    return `idem:${subject}:${key}`;
  }
}
