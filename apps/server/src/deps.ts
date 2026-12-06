import type { Redis } from 'ioredis';
import type { Config } from './config';

/** Everything the app needs from outside, injectable for tests. */
export interface AppDeps {
  config: Config;
  redis: Redis;
  now?: () => Date;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export type ResolvedDeps = Required<AppDeps>;

export function resolveDeps(deps: AppDeps): ResolvedDeps {
  return {
    now: () => new Date(),
    random: Math.random,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    ...deps,
  };
}
