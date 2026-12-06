import { useSyncExternalStore } from 'react';

/**
 * The payment that just succeeded, so Home can celebrate it (confetti + "DONE" on
 * its card) after the Add Payment modal closes. In memory only.
 */
let current: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function celebratePayment(paymentId: string): void {
  current = paymentId;
  emit();
}

export function clearCelebration(): void {
  current = null;
  emit();
}

export function useCelebratedPayment(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}
