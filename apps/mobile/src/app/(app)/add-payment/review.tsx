import {
  CARD_BRAND_LABELS,
  cardLast4,
  detectCardBrand,
  type CreatePaymentRequestInput,
} from '@workiz/shared';
import { router, usePreventRemove, useNavigation } from 'expo-router';
import { ChevronLeft, ShieldCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { ApiRequestError } from '@/lib/api/client';
import { useCreatePayment } from '@/lib/api/payments';
import { formatCents } from '@/lib/format';
import { usePaymentDraft } from '@/lib/payment-draft';
import { colors, radius, sizes, spacing } from '@/theme';
import { AppHeader, Button, Card, FormScreen, headerIcon, Screen, Text } from '@/ui';

/** Final check before charging. Retries reuse the same Idempotency-Key, so nothing is charged twice. */
export default function ReviewScreen() {
  const { draft, ensureAttemptKey, setResult } = usePaymentDraft();
  const { mutateAsync, isPending, error, phase, reset } = useCreatePayment();
  const navigation = useNavigation();

  // Don't let the user leave while a charge is in flight.
  usePreventRemove(isPending, () => {});

  const body = toRequest(draft);
  const brand = draft.card ? detectCardBrand(draft.card.number) : null;

  const charge = async () => {
    if (!body) return;
    reset();
    try {
      const payment = await mutateAsync({ body, key: ensureAttemptKey() });
      setResult(payment);
      router.replace('/add-payment/result');
    } catch {
      // Shown below from `error`.
    }
  };

  const apiError = error instanceof ApiRequestError ? error : null;
  const isValidation = apiError?.code === 'validation_error';

  return (
    <Screen>
      <AppHeader
        title="Review"
        left={
          isPending
            ? undefined
            : {
                icon: <ChevronLeft {...headerIcon} />,
                onPress: () => navigation.goBack(),
                label: 'Back',
              }
        }
      />
      <FormScreen
        footer={
          <>
            {isPending ? (
              <Text variant="caption" color={colors.text.secondary} style={styles.center}>
                {phase.kind === 'sending' && phase.attempt > 1
                  ? `Connection issue, retrying safely (attempt ${phase.attempt} of 4)…`
                  : 'Processing payment…'}
              </Text>
            ) : null}
            <Button
              testID="charge"
              title={
                apiError && !isValidation
                  ? 'Try again'
                  : `Charge ${draft.amountCents ? formatCents(draft.amountCents) : ''}`
              }
              onPress={() => void charge()}
              loading={isPending}
              disabled={!body}
            />
          </>
        }
      >
        <Card>
          <Text variant="overline" color={colors.text.overline}>
            Amount
          </Text>
          <Text variant="display" numeric>
            {draft.amountCents ? formatCents(draft.amountCents) : '—'}
          </Text>
          <View style={styles.rows}>
            <Row label="Customer" value={draft.customerName} />
            {draft.method === 'card' && draft.card ? (
              <>
                <Row
                  label="Card"
                  value={`${brand ? CARD_BRAND_LABELS[brand] : 'Card'} •••• ${cardLast4(draft.card.number)}`}
                />
                <Row label="Expires" value={draft.card.expiry} />
                <Row label="Name on card" value={draft.card.cardholderName.trim()} last />
              </>
            ) : null}
            {draft.method === 'check' && draft.check ? (
              <>
                <Row label="Routing" value={draft.check.routingNumber} />
                <Row label="Account" value={`•••• ${draft.check.accountNumber.slice(-4)}`} />
                <Row label="Check #" value={draft.check.checkNumber} last />
              </>
            ) : null}
          </View>
        </Card>

        {apiError ? (
          <View style={styles.errorBox} accessibilityLiveRegion="polite">
            <Text variant="bodyStrong" color={colors.pill.danger.fg}>
              {isValidation ? 'Please check the payment details' : "The payment didn't go through"}
            </Text>
            <Text variant="caption" color={colors.pill.danger.fg}>
              {isValidation
                ? Object.values(apiError.fields ?? {}).join('\n') || apiError.message
                : `${apiError.message} You won't be charged twice if you try again.`}
            </Text>
            {isValidation ? (
              <Button variant="outline" title="Edit details" onPress={() => navigation.goBack()} />
            ) : null}
          </View>
        ) : null}

        <View style={styles.secure}>
          <ShieldCheck
            color={colors.text.secondary}
            size={sizes.iconSmall}
            strokeWidth={sizes.iconStroke}
          />
          <Text variant="caption" color={colors.text.secondary} style={styles.flex}>
            Demo processor: no real money moves. Amounts ending in .13 are declined.
          </Text>
        </View>
      </FormScreen>
    </Screen>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Text color={colors.text.secondary}>{label}</Text>
      <Text variant="bodyStrong" style={styles.value} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function toRequest(
  d: ReturnType<typeof usePaymentDraft>['draft'],
): CreatePaymentRequestInput | null {
  if (!d.amountCents || !d.customerName) return null;
  if (d.method === 'card' && d.card) {
    return {
      method: 'card',
      amountCents: d.amountCents,
      customerName: d.customerName,
      card: d.card,
    };
  }
  if (d.method === 'check' && d.check) {
    return {
      method: 'check',
      amountCents: d.amountCents,
      customerName: d.customerName,
      check: d.check,
    };
  }
  return null;
}

const styles = StyleSheet.create({
  rows: { marginTop: spacing.lg },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.lg,
    paddingVertical: spacing.md,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.divider,
  },
  value: { flexShrink: 1, textAlign: 'right' },
  errorBox: {
    backgroundColor: colors.pill.danger.bg,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  secure: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
});
