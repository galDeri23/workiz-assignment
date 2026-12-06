import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { ApiRequestError } from './api/client';

// Refetch stale data when the app comes back to the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
}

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
