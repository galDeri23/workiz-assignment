import { QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from './api/client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retry only what can succeed on retry: never 4xx validation/auth errors.
      retry: (count, err) => err instanceof ApiRequestError && err.retryable && count < 2,
    },
    mutations: { retry: false },
  },
});
