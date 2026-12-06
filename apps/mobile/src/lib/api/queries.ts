import { useQuery } from '@tanstack/react-query';
import type { StatsResponse } from '@workiz/shared';
import { useToken } from '../auth/AuthProvider';
import { apiRequest } from './client';

/** The device's IANA zone, so "today" on the server is the technician's today (DECISIONS B7). */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Invalidate these after a payment so Home and Reports update right away (DECISIONS M4). */
export const queryKeys = {
  stats: ['stats'] as const,
  payments: ['payments'] as const,
};

export function useStats() {
  const token = useToken();
  const tz = deviceTimeZone();
  return useQuery({
    queryKey: [...queryKeys.stats, tz],
    queryFn: ({ signal }) => apiRequest<StatsResponse>('/stats', { token, query: { tz }, signal }),
  });
}
