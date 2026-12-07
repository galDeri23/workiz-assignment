import type { CustomersResponse } from '@workiz/shared';
import type { FastifyInstance } from 'fastify';
import type { ResolvedDeps } from '../deps';
import { listCustomers } from '../services/customers';
import { PaymentsRepo } from '../services/payments-repo';

export function customerRoutes(app: FastifyInstance, { redis, now }: ResolvedDeps) {
  const repo = new PaymentsRepo(redis);

  /** GET /customers: everyone who has paid before, most recent first (DECISIONS B17). */
  app.get('/customers', async (): Promise<CustomersResponse> => {
    const payments = await repo.listInRange(0, now().getTime());
    return { items: listCustomers(payments) };
  });
}
