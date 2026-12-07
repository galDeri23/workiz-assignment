import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type {
  CustomersResponse,
  ListPaymentsResponse,
  PaymentMethod,
  PaymentStatus,
  StatsResponse,
} from '@workiz/shared';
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
  customers: ['customers'] as const,
};

/** Everyone who has paid before, for picking a returning customer (DECISIONS B17). */
export function useCustomers() {
  const token = useToken();
  return useQuery({
    queryKey: queryKeys.customers,
    queryFn: ({ signal }) => apiRequest<CustomersResponse>('/customers', { token, signal }),
    select: (data) => data.items,
    staleTime: 60_000,
  });
}

export function useStats() {
  const token = useToken();
  const tz = deviceTimeZone();
  return useQuery({
    queryKey: [...queryKeys.stats, tz],
    queryFn: ({ signal }) => apiRequest<StatsResponse>('/stats', { token, query: { tz }, signal }),
  });
}

export interface ReportFilters {
  /** ISO instants; the app computes the range in the device's time zone. Absent = all time. */
  from?: string;
  to?: string;
  method?: PaymentMethod;
  status?: PaymentStatus;
}

const REPORT_PAGE_SIZE = 25;

/**
 * Reports list, one page at a time (keyset cursor, see the data model in DECISIONS). While filters
 * change, the previous results stay on screen instead of flashing a spinner.
 */
export function usePaymentsReport(filters: ReportFilters) {
  const token = useToken();
  return useInfiniteQuery({
    queryKey: [...queryKeys.payments, 'list', filters],
    queryFn: ({ pageParam, signal }) =>
      apiRequest<ListPaymentsResponse>('/payments', {
        token,
        query: { ...filters, limit: REPORT_PAGE_SIZE, cursor: pageParam },
        signal,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

/** Paid / declined counts for the status chips: same range and method, any status. */
export function useStatusCounts(filters: Omit<ReportFilters, 'status'>) {
  const token = useToken();
  return useQuery({
    queryKey: [...queryKeys.payments, 'counts', filters],
    queryFn: ({ signal }) =>
      apiRequest<ListPaymentsResponse>('/payments', {
        token,
        query: { ...filters, limit: 1 },
        signal,
      }),
    select: (r) => r.summary,
    placeholderData: keepPreviousData,
  });
}
