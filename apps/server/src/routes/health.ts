import type { FastifyInstance } from 'fastify';
import type { ResolvedDeps } from '../deps';

export function healthRoutes(app: FastifyInstance, { redis }: ResolvedDeps) {
  app.get('/health', async (_req, reply) => {
    try {
      await redis.ping();
      return { status: 'ok', redis: 'ok' };
    } catch {
      return reply.code(503).send({ status: 'degraded', redis: 'unreachable' });
    }
  });
}
