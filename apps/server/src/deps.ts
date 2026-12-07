import type { Redis } from 'ioredis';
import type { Config } from './config';
import type { ChatModel, Transcriber } from './services/assistant';

/** Everything the app needs from outside, injectable for tests. */
export interface AppDeps {
  config: Config;
  redis: Redis;
  now?: () => Date;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** The assistant's model; null = use OpenAI when OPENAI_API_KEY is set. */
  chatModel?: ChatModel | null;
  /** Speech to text for voice questions; null = OpenAI when OPENAI_API_KEY is set. */
  transcriber?: Transcriber | null;
}

export type ResolvedDeps = Required<AppDeps>;

export function resolveDeps(deps: AppDeps): ResolvedDeps {
  return {
    now: () => new Date(),
    random: Math.random,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    chatModel: null,
    transcriber: null,
    ...deps,
  };
}
