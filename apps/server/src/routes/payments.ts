import { randomUUID } from 'node:crypto';
import {
  CreatePaymentRequestSchema,
  ListPaymentsQuerySchema,
  type ListPaymentsResponse,
  type Payment,
} from '@workiz/shared';
import type { FastifyInstance } from 'fastify';
import type { ResolvedDeps } from '../deps';
import { HttpError, parseOrThrow } from '../errors';
import { decide, toPayment } from '../services/gateway';
import { Idempotency } from '../services/idempotency';
import { PaymentsRepo } from '../services/payments-repo';

const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,128}$/;
const LATENCY_MS = { min: 300, max: 1500 };
const TRANSIENT_FAILURE_RATE = 0.1;

export function paymentRoutes(app: FastifyInstance, deps: ResolvedDeps) {
  const { redis, config, now, random, sleep } = deps;
  const repo = new PaymentsRepo(redis);
  const idem = new Idempotency(redis, config.JWT_SECRET);

  app.post('/payments', async (req, reply) => {
    const key = req.headers['idempotency-key'];
    if (typeof key !== 'string' || !IDEMPOTENCY_KEY.test(key)) {
      throw new HttpError(
        400,
        'idempotency_key_required',
        'Missing or invalid Idempotency-Key header',
      );
    }
    const body = parseOrThrow(CreatePaymentRequestSchema, req.body);
    const subject = req.user.sub;
    const fingerprint = idem.fingerprint(body);

    const begin = await idem.begin(subject, key, fingerprint);
    switch (begin.kind) {
      case 'mismatch':
        throw new HttpError(
          422,
          'idempotency_key_reused',
          'This Idempotency-Key was already used for a different payment',
        );
      case 'in_progress':
        void reply.header('Retry-After', '1');
        throw new HttpError(409, 'request_in_progress', 'This payment is still being processed');
      case 'replay':
        return reply.code(begin.statusCode).header('Idempotent-Replayed', 'true').send(begin.body);
    }

    try {
      if (config.SIMULATE_FAILURES) {
        await sleep(LATENCY_MS.min + Math.floor(random() * (LATENCY_MS.max - LATENCY_MS.min)));
        if (random() < TRANSIENT_FAILURE_RATE) {
          // Retryable and nothing persisted: free the key so the retry can go through.
          await idem.release(subject, key);
          void reply.header('Retry-After', '1');
          throw new HttpError(
            503,
            'service_unavailable',
            'The payment service is temporarily unavailable. Please try again.',
          );
        }
      }

      const { failureReason } = decide(body);
      const payment = toPayment(body, randomUUID(), now(), failureReason);
      const multi = repo.addToMulti(redis.multi(), payment);
      idem.addCompleteToMulti(multi, subject, key, fingerprint, 201, payment);
      const results = await multi.exec();
      const failed = results?.find(([err]) => err);
      if (!results || failed) throw failed?.[0] ?? new Error('Redis transaction was aborted');
      return reply.code(201).send(payment);
    } catch (err) {
      if (!(err instanceof HttpError)) await idem.release(subject, key).catch(() => {});
      throw err;
    }
  });

  app.get('/payments/:id', async (req) => {
    const { id } = req.params as { id: string };
    const payment = await repo.get(id);
    if (!payment) throw new HttpError(404, 'not_found', 'Payment not found');
    return payment;
  });

  app.get('/payments', async (req): Promise<ListPaymentsResponse> => {
    const q = parseOrThrow(ListPaymentsQuerySchema, req.query);
    const fromMs = q.from ? Date.parse(q.from) : 0;
    const toMs = q.to ? Date.parse(q.to) : now().getTime();
    const cursor = q.cursor ? decodeCursor(q.cursor) : null;

    // Filtering in memory is fine at this scale (DECISIONS, "Redis data model").
    const matching = (await repo.listInRange(fromMs, toMs)).filter(
      (p) => (!q.method || p.method === q.method) && (!q.status || p.status === q.status),
    );

    const start = cursor ? matching.findIndex((p) => isAfterCursor(p, cursor)) : 0;
    const page = start === -1 ? [] : matching.slice(start, start + q.limit);
    const last = page.at(-1);
    const hasMore = start !== -1 && start + q.limit < matching.length;

    const succeeded = matching.filter((p) => p.status === 'succeeded');
    return {
      items: page,
      nextCursor: hasMore && last ? encodeCursor(last) : null,
      summary: {
        count: matching.length,
        succeededCount: succeeded.length,
        failedCount: matching.length - succeeded.length,
        collectedCents: succeeded.reduce((sum, p) => sum + p.amountCents, 0),
      },
    };
  });
}

/*
 * Keyset cursor: the last item's (createdAt, id). Unlike an offset, it stays
 * correct when new payments arrive between pages.
 */
interface Cursor {
  t: number;
  id: string;
}

function encodeCursor(p: Payment): string {
  return Buffer.from(JSON.stringify({ t: Date.parse(p.createdAt), id: p.id })).toString(
    'base64url',
  );
}

function decodeCursor(raw: string): Cursor {
  try {
    const c = JSON.parse(Buffer.from(raw, 'base64url').toString()) as Cursor;
    if (typeof c.t === 'number' && typeof c.id === 'string') return c;
  } catch {
    // fall through
  }
  throw new HttpError(400, 'validation_error', 'Invalid cursor', { cursor: 'Invalid cursor' });
}

/** True if `p` comes after the cursor in newest-first order (ZREVRANGE ties: id descending). */
function isAfterCursor(p: Payment, c: Cursor): boolean {
  const t = Date.parse(p.createdAt);
  return t < c.t || (t === c.t && p.id < c.id);
}
