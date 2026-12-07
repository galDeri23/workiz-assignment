import { z } from 'zod';

const DEV_JWT_SECRET = 'dev-only-secret-change-me';

const Bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    HOST: z.string().default('0.0.0.0'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    REDIS_URL: z.string().default('redis://localhost:6379'),
    JWT_SECRET: z.string().min(16).default(DEV_JWT_SECRET),
    /** The single technician account (no user database: DECISIONS B3). */
    DEMO_EMAIL: z.email().default('tech@workiz.com'),
    DEMO_PASSWORD: z.string().min(1).default('Workiz123!'),
    /** Random latency and transient 503s on payment creation (DECISIONS B6). */
    SIMULATE_FAILURES: Bool.default(true),
    DAILY_GOAL_CENTS: z.coerce.number().int().positive().default(1500_00),
    /** The in-app assistant (DECISIONS B16). Without a key, /assistant/chat answers 503. */
    OPENAI_API_KEY: z
      .string()
      .optional()
      .transform((v) => v || undefined), // an empty OPENAI_API_KEY= means not set
    OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
    /** Speech to text for voice questions. */
    OPENAI_TRANSCRIBE_MODEL: z.string().default('gpt-4o-mini-transcribe'),
    /** Any OpenAI-compatible endpoint (a proxy, Azure, a local stub). */
    OPENAI_BASE_URL: z.url().default('https://api.openai.com/v1'),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.JWT_SECRET !== DEV_JWT_SECRET, {
    error: 'JWT_SECRET must be set in production',
    path: ['JWT_SECRET'],
  });

export type Config = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return EnvSchema.parse(env);
}
