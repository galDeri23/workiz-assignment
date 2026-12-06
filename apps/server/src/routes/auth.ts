import { createHash, timingSafeEqual } from 'node:crypto';
import { LoginRequestSchema, type LoginResponse } from '@workiz/shared';
import type { FastifyInstance } from 'fastify';
import type { ResolvedDeps } from '../deps';
import { HttpError, parseOrThrow } from '../errors';

export const TOKEN_TTL = '7d';
export const TECHNICIAN_SUBJECT = 'technician';

/** Compares digests so the time taken doesn't reveal how much of the secret matched. */
function safeEqual(a: string, b: string): boolean {
  const digest = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function authRoutes(app: FastifyInstance, { config }: ResolvedDeps) {
  app.post(
    '/auth/login',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req): Promise<LoginResponse> => {
      const { email, password } = parseOrThrow(LoginRequestSchema, req.body);
      const emailOk = safeEqual(email, config.DEMO_EMAIL.toLowerCase());
      const passwordOk = safeEqual(password, config.DEMO_PASSWORD);
      if (!emailOk || !passwordOk) {
        throw new HttpError(401, 'invalid_credentials', 'Email or password is incorrect');
      }
      const token = app.jwt.sign({ sub: TECHNICIAN_SUBJECT }, { expiresIn: TOKEN_TTL });
      const { exp } = app.jwt.decode<{ exp: number }>(token) ?? { exp: 0 };
      return { token, expiresAt: new Date(exp * 1000).toISOString() };
    },
  );
}
