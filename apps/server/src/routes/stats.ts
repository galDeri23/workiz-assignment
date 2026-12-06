import type { FastifyInstance } from 'fastify';
import type { ResolvedDeps } from '../deps';
import { parseTimeZone } from '../lib/time';
import { PaymentsRepo } from '../services/payments-repo';
import { computeStats } from '../services/stats';

export function statsRoutes(app: FastifyInstance, { redis, config, now }: ResolvedDeps) {
  const repo = new PaymentsRepo(redis);

  /** GET /stats?tz=Asia/Jerusalem: "today" and "this week" in the technician's time zone (DECISIONS B7). */
  app.get('/stats', async (req) => {
    const { tz } = req.query as { tz?: string };
    return computeStats(repo, now(), parseTimeZone(tz), config.DAILY_GOAL_CENTS);
  });
}
