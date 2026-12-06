import type { FastifyError, FastifyInstance } from 'fastify';
import { issuesToFieldErrors, type ApiError } from '@workiz/shared';
import type { z } from 'zod';

/** An error with a stable `code` the app can switch on. Serialized as ApiError. */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new HttpError(
      400,
      'validation_error',
      'Some fields are invalid',
      issuesToFieldErrors(result.error),
    );
  }
  return result.data;
}

function body(code: string, message: string, fields?: Record<string, string>): ApiError {
  return { error: { code, message, ...(fields ? { fields } : {}) } };
}

export function registerErrorHandling(app: FastifyInstance) {
  app.setNotFoundHandler((_req, reply) => {
    void reply.code(404).send(body('not_found', 'Not found'));
  });

  app.setErrorHandler((err: FastifyError | HttpError, req, reply) => {
    if (err instanceof HttpError) {
      return reply.code(err.statusCode).send(body(err.code, err.message, err.fields));
    }
    const status = err.statusCode ?? 500;
    if (status === 429) {
      return reply
        .code(429)
        .send(body('rate_limited', 'Too many attempts. Try again in a minute.'));
    }
    if (status < 500) {
      const code = err.code === 'FST_ERR_CTP_INVALID_JSON_BODY' ? 'invalid_json' : 'bad_request';
      return reply.code(status).send(body(code, err.message));
    }
    req.log.error({ err }, 'unhandled error');
    return reply.code(500).send(body('internal_error', 'Something went wrong. Please try again.'));
  });
}
