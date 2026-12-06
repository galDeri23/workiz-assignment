import type { CardDetailsInput, CheckDetailsInput, Payment, PaymentMethod } from '@workiz/shared';
import * as Crypto from 'expo-crypto';
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { ScannedCard } from './ocr/card-parser';

/**
 * Everything typed in the Add Payment flow. Lives only in memory while the modal
 * is open: card data is never persisted, and it's dropped as soon as a charge is done.
 */
export interface PaymentDraft {
  amountCents: number | null;
  customerName: string;
  method: PaymentMethod | null;
  card: CardDetailsInput | null;
  check: CheckDetailsInput | null;
  /**
   * One Idempotency-Key per attempt. Reused on every retry of the same attempt;
   * reset whenever the payment details change, so an edited payment is a new attempt.
   */
  attemptKey: string | null;
  result: Payment | null;
}

const EMPTY: PaymentDraft = {
  amountCents: null,
  customerName: '',
  method: null,
  card: null,
  check: null,
  attemptKey: null,
  result: null,
};

interface DraftContextValue {
  draft: PaymentDraft;
  /** Changes payment details; starts a new attempt. */
  update: (patch: Partial<Omit<PaymentDraft, 'attemptKey' | 'result'>>) => void;
  /** The key for the current attempt, created on first use. */
  ensureAttemptKey: () => string;
  setResult: (payment: Payment) => void;
  /** Hand-off from the card scanner to the card form; the form takes it once. */
  scannedCard: ScannedCard | null;
  setScannedCard: (scan: ScannedCard | null) => void;
  /** Same customer and amount, new card: used after a decline. */
  startNewAttempt: () => void;
}

const DraftContext = createContext<DraftContextValue | null>(null);

export function PaymentDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<PaymentDraft>(EMPTY);
  const [scannedCard, setScannedCard] = useState<ScannedCard | null>(null);

  const update = useCallback<DraftContextValue['update']>((patch) => {
    setDraft((d) => ({ ...d, ...patch, attemptKey: null, result: null }));
  }, []);

  const ensureAttemptKey = useCallback(() => {
    let key = draft.attemptKey;
    if (!key) {
      key = Crypto.randomUUID();
      const created = key;
      setDraft((d) => ({ ...d, attemptKey: d.attemptKey ?? created }));
    }
    return key;
  }, [draft.attemptKey]);

  const setResult = useCallback((payment: Payment) => {
    // The charge is done: forget the full card number and CVV right away.
    setDraft((d) => ({ ...d, result: payment, card: null, check: null }));
  }, []);

  const startNewAttempt = useCallback(() => {
    setDraft((d) => ({ ...d, card: null, check: null, attemptKey: null, result: null }));
  }, []);

  const value = useMemo(
    () => ({
      draft,
      update,
      ensureAttemptKey,
      setResult,
      startNewAttempt,
      scannedCard,
      setScannedCard,
    }),
    [draft, update, ensureAttemptKey, setResult, startNewAttempt, scannedCard],
  );
  return <DraftContext value={value}>{children}</DraftContext>;
}

export function usePaymentDraft(): DraftContextValue {
  const ctx = use(DraftContext);
  if (!ctx) throw new Error('usePaymentDraft must be used inside <PaymentDraftProvider>');
  return ctx;
}
