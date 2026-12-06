import { buildApp } from './app';
import { loadConfig } from './config';
import { createRedis } from './redis';

const config = loadConfig();
const redis = createRedis(config.REDIS_URL);
const app = await buildApp({ config, redis });

const shutdown = async () => {
  await app.close();
  redis.disconnect();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());

try {
  await app.listen({ port: config.PORT, host: config.HOST });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
