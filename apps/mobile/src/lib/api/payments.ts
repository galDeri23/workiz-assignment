import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreatePaymentRequestInput, Payment } from '@workiz/shared';
import { useState } from 'react';
import { useToken } from '../auth/AuthProvider';
import { withRetries } from '../payment-flow';
import { ApiRequestError, apiRequest } from './client';
import { queryKeys } from './queries';

export type ChargePhase = { kind: 'idle' } | { kind: 'sending'; attempt: number };

/**
 * POST /payments with automatic retries on the same Idempotency-Key.
 * On success, Home and Reports are invalidated so they update right away (DECISIONS M4).
 */
export function useCreatePayment() {
  const token = useToken();
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<ChargePhase>({ kind: 'idle' });

  const mutation = useMutation({
    mutationFn: async ({ body, key }: { body: CreatePaymentRequestInput; key: string }) => {
      setPhase({ kind: 'sending', attempt: 1 });
      try {
        return await withRetries(
          () =>
            apiRequest<Payment>('/payments', {
              method: 'POST',
              token,
              body,
              headers: { 'Idempotency-Key': key },
            }),
          {
            isRetryable: (err) => (err instanceof ApiRequestError ? err : null),
            onRetry: (attempt) => setPhase({ kind: 'sending', attempt: attempt + 1 }),
          },
        );
      } finally {
        setPhase({ kind: 'idle' });
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.stats });
      void queryClient.invalidateQueries({ queryKey: queryKeys.payments });
      void queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    },
  });

  return { ...mutation, phase };
}
