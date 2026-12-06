import Fastify from 'fastify';

export function buildApp() {
  const app = Fastify({
    logger: {
      // Card data must never reach the logs (DECISIONS B5).
      redact: ['req.body.cardNumber', 'req.body.cvv', 'req.headers.authorization'],
    },
  });

  app.get('/health', async () => ({ status: 'ok' }));

  return app;
}
