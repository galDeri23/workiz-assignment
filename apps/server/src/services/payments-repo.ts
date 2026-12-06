import type { Payment } from '@workiz/shared';
import type { ChainableCommander, Redis } from 'ioredis';

/*
 * Redis layout (DECISIONS, "Redis data model"):
 *   payment:{id}       STRING  Payment JSON (no full card number, no CVV)
 *   payments:by_time   ZSET    score = createdAt (ms) → id
 */
const BY_TIME = 'payments:by_time';
const paymentKey = (id: string) => `payment:${id}`;

export class PaymentsRepo {
  constructor(private readonly redis: Redis) {}

  /** Adds the writes for one payment to a MULTI so it lands together with other writes. */
  addToMulti(multi: ChainableCommander, payment: Payment): ChainableCommander {
    return multi
      .set(paymentKey(payment.id), JSON.stringify(payment))
      .zadd(BY_TIME, Date.parse(payment.createdAt), payment.id);
  }

  async save(payment: Payment): Promise<void> {
    await this.addToMulti(this.redis.multi(), payment).exec();
  }

  async get(id: string): Promise<Payment | null> {
    const raw = await this.redis.get(paymentKey(id));
    return raw ? (JSON.parse(raw) as Payment) : null;
  }

  /** Payments with fromMs <= createdAt <= toMs, newest first. */
  async listInRange(fromMs: number, toMs: number): Promise<Payment[]> {
    const ids = await this.redis.zrevrangebyscore(BY_TIME, toMs, fromMs);
    return this.getMany(ids);
  }

  async latest(count: number): Promise<Payment[]> {
    const ids = await this.redis.zrevrange(BY_TIME, 0, count - 1);
    return this.getMany(ids);
  }

  private async getMany(ids: string[]): Promise<Payment[]> {
    if (ids.length === 0) return [];
    const raws = await this.redis.mget(ids.map(paymentKey));
    return raws.flatMap((raw) => (raw ? [JSON.parse(raw) as Payment] : []));
  }
}
