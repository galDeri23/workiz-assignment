import { ApiErrorSchema } from '@workiz/shared';
import { API_URL, REQUEST_TIMEOUT_MS } from './config';

/** Every failed request becomes one of these, so screens can switch on `code`. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
    readonly retryAfterMs?: number,
  ) {
    super(message);
  }

  /** Network failures, timeouts, 5xx and "still processing": safe to retry with the same key. */
  get retryable(): boolean {
    return this.status === 0 || this.status >= 500 || this.code === 'request_in_progress';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
  query?: Record<string, string | number | undefined>;
  signal?: AbortSignal;
  /** Overrides REQUEST_TIMEOUT_MS, for slow endpoints such as the assistant. */
  timeoutMs?: number;
}

type UnauthorizedListener = () => void;
let onUnauthorized: UnauthorizedListener | null = null;

/** The session registers here so any 401 on an authenticated call logs the user out. */
export function setUnauthorizedListener(listener: UnauthorizedListener | null) {
  onUnauthorized = listener;
}

/** For requests made outside apiRequest (streaming): a 401 signs out the same way. */
export function reportUnauthorized() {
  onUnauthorized?.();
}

/** Turns an error response body into the same ApiRequestError apiRequest throws. */
export function errorFromResponse(status: number, data: unknown): ApiRequestError {
  const parsed = ApiErrorSchema.safeParse(data);
  return new ApiRequestError(
    status,
    parsed.success ? parsed.data.error.code : 'http_error',
    parsed.success ? parsed.data.error.message : `Request failed (${status})`,
    parsed.success ? parsed.data.error.fields : undefined,
  );
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const url = new URL(API_URL + path);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? REQUEST_TIMEOUT_MS);
  opts.signal?.addEventListener('abort', () => controller.abort());

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: opts.method ?? 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...opts.headers,
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(
      0,
      controller.signal.aborted ? 'timeout' : 'network_error',
      controller.signal.aborted
        ? 'The server took too long to respond. Please try again.'
        : "Can't reach the server. Check your connection and try again.",
    );
  } finally {
    clearTimeout(timeout);
  }

  const data: unknown = await res.json().catch(() => null);
  if (res.ok) return data as T;

  if (res.status === 401 && opts.token) onUnauthorized?.();

  const parsed = ApiErrorSchema.safeParse(data);
  const retryAfter = Number(res.headers.get('retry-after'));
  throw new ApiRequestError(
    res.status,
    parsed.success ? parsed.data.error.code : 'http_error',
    parsed.success ? parsed.data.error.message : `Request failed (${res.status})`,
    parsed.success ? parsed.data.error.fields : undefined,
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined,
  );
}
