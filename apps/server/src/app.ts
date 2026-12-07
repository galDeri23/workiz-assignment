import fastifyJwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import { resolveDeps, type AppDeps } from './deps';
import { HttpError, registerErrorHandling } from './errors';
import { assistantRoutes } from './routes/assistant';
import { authRoutes } from './routes/auth';
import { healthRoutes } from './routes/health';
import { customerRoutes } from './routes/customers';
import { paymentRoutes } from './routes/payments';
import { statsRoutes } from './routes/stats';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

export async function buildApp(input: AppDeps) {
  const deps = resolveDeps(input);
  const { config } = deps;

  const app = Fastify({
    trustProxy: true, // behind Railway's proxy: needed for per-IP rate limiting
    logger: {
      level: config.LOG_LEVEL,
      // Bodies aren't logged, but card fields are redacted in case one ever is (DECISIONS B5).
      redact: [
        'req.headers.authorization',
        'req.body.card.number',
        'req.body.card.cvv',
        'body.card.number',
        'body.card.cvv',
      ],
    },
  });

  registerErrorHandling(app);
  await app.register(rateLimit, { global: false });
  await app.register(fastifyJwt, { secret: config.JWT_SECRET });

  healthRoutes(app, deps);
  authRoutes(app, deps);

  await app.register(async (secured) => {
    secured.addHook('onRequest', async (req) => {
      try {
        await req.jwtVerify();
      } catch {
        throw new HttpError(401, 'unauthorized', 'Your session has expired. Please log in again.');
      }
    });
    paymentRoutes(secured, deps);
    statsRoutes(secured, deps);
    customerRoutes(secured, deps);
    assistantRoutes(secured, deps);
  });

  return app;
}
