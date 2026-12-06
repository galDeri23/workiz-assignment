import { Redis } from 'ioredis';

export function createRedis(url: string): Redis {
  // family 0: resolve both IPv4 and IPv6 (Railway's private network can be IPv6-only).
  return new Redis(url, { maxRetriesPerRequest: 3, family: 0 });
}
