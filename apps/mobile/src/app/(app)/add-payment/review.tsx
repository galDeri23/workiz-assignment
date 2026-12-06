import {
  CARD_BRAND_LABELS,
  cardLast4,
  detectCardBrand,
  formatCents,
  type CreatePaymentRequestInput,
} from '@workiz/shared';
import { router, usePreventRemove, useNavigation } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import logo from '../../../../assets/images/splash-logo.png';
import { ApiRequestError } from '@/lib/api/client';
import { useCreatePayment } from '@/lib/api/payments';
import { celebratePayment } from '@/lib/celebration';
import { chargeCents, usePaymentDraft, type PaymentDraft } from '@/lib/payment-draft';
import {
  parseCustomTip,
  percentTipCents,
  TIP_PERCENTS,
  tipBreakdown,
  type TipChoice,
} from '@/lib/tips';
import { colors, fonts, radius, spacing } from '@/theme';
import { Button, lightHeaderIcon, ProcessingArt, Screen, Text, TextField } from '@/ui';

const DEFAULT_TIP: TipChoice = { kind: 'percent', percent: 15 };

/**
 * Tip, approve, process (styled after the Workiz card-reader screens). The tip is part
 * of the charged amount; changing it starts a new attempt with a new Idempotency-Key,
 * while "Try again" after an error reuses the key, so nothing is charged twice.
 */
export default function ApproveScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { draft, update, ensureAttemptKey, setResult } = usePaymentDraft();
  const { mutateAsync, isPending, error, phase, reset } = useCreatePayment();
  const [customText, setCustomText] = useState(
    draft.tipChoice?.kind === 'custom' && draft.tipCents ? (draft.tipCents / 100).toFixed(2) : '',
  );
  const [customError, setCustomError] = useState<string>();
  const base = draft.amountCents ?? 0;
  const choice = draft.tipChoice ?? DEFAULT_TIP;

  // First visit: store the default tip so the draft and the screen agree.
  useEffect(() => {
    if (draft.tipChoice === null && base > 0) {
      update({ tipChoice: DEFAULT_TIP, tipCents: percentTipCents(base, 15) });
    }
  }, [draft.tipChoice, base, update]);

  usePreventRemove(isPending, () => {});

  const pick = (next: TipChoice) => {
    reset();
    setCustomError(undefined);
    if (next.kind === 'percent')
      update({ tipChoice: next, tipCents: percentTipCents(base, next.percent) });
    else if (next.kind === 'none') update({ tipChoice: next, tipCents: 0 });
    else {
      const parsed = parseCustomTip(customText, base);
      update({ tipChoice: next, tipCents: parsed.ok ? parsed.cents : 0 });
    }
  };

  const onCustomChange = (text: string) => {
    setCustomText(text);
    const parsed = parseCustomTip(text, base);
    setCustomError(parsed.ok ? undefined : parsed.error);
    if (parsed.ok) update({ tipChoice: { kind: 'custom' }, tipCents: parsed.cents });
  };

  const body = toRequest(draft);
  const approve = async () => {
    if (!body || customError) return;
    reset();
    try {
      const payment = await mutateAsync({ body, key: ensureAttemptKey() });
      setResult(payment);
      if (payment.status === 'succeeded') {
        // Home celebrates it: confetti and "DONE" on the payment's card.
        celebratePayment(payment.id);
        router.dismissTo('/');
      } else {
        router.replace('/add-payment/result');
      }
    } catch {
      // Shown below from `error`.
    }
  };

  const apiError = error instanceof ApiRequestError ? error : null;
  const isValidation = apiError?.code === 'validation_error';
  const title = draft.method === 'check' ? 'Check payment' : 'Card payment';
  const total = chargeCents(draft);

  if (isPending) {
    return (
      <Screen white>
        <View style={[styles.processing, { paddingTop: insets.top + spacing.lg }]}>
          <Header title={title} />
          <Amount total={total} breakdown={tipBreakdown(base, draft.tipCents)} />
          <View style={styles.art}>
            <ProcessingArt method={draft.method === 'check' ? 'check' : 'card'} />
          </View>
          <Text variant="h2" style={styles.center} accessibilityLiveRegion="polite">
            {phase.kind === 'sending' && phase.attempt > 1
              ? `Connection issue, retrying… (${phase.attempt} of 4)`
              : 'Processing payment…'}
          </Text>
          <Text color={colors.text.tertiary} style={[styles.center, styles.processingNote]}>
            {phase.kind === 'sending' && phase.attempt > 1
              ? "It's safe: the payment can't go through twice."
              : "You'll see confirmation once the payment is processed"}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen white>
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
        >
          <ChevronLeft {...lightHeaderIcon} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Header title={title} />
        <Amount total={total} breakdown={tipBreakdown(base, draft.tipCents)} />
        <Text variant="caption" color={colors.text.secondary} style={styles.center}>
          {draft.customerName} · {methodLine(draft)}
        </Text>

        <Text variant="h2" style={[styles.center, styles.tipTitle]}>
          Add a tip?
        </Text>
        <View style={styles.tiles}>
          {TIP_PERCENTS.map((percent) => {
            const selected = choice.kind === 'percent' && choice.percent === percent;
            return (
              <Pressable
                key={percent}
                testID={`tip-${percent}`}
                onPress={() => pick({ kind: 'percent', percent })}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${percent}% tip, ${formatCents(percentTipCents(base, percent))}`}
                style={[styles.tile, selected && styles.tileSelected]}
              >
                <Text
                  style={[styles.tilePercent, { color: selected ? '#FFFFFF' : colors.accent.blue }]}
                >
                  {percent}%
                </Text>
                <Text
                  style={[styles.tileAmount, { color: selected ? '#FFFFFF' : colors.accent.blue }]}
                >
                  {shortCents(percentTipCents(base, percent))}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.tipRow}>
          <TipButton
            label="Custom tip amount"
            selected={choice.kind === 'custom'}
            onPress={() => pick({ kind: 'custom' })}
            testID="tip-custom"
            wide
          />
          <TipButton
            label="No tip"
            selected={choice.kind === 'none'}
            onPress={() => pick({ kind: 'none' })}
            testID="tip-none"
          />
        </View>
        {choice.kind === 'custom' ? (
          <TextField
            testID="tip-custom-input"
            label="Tip amount ($)"
            placeholder="0.00"
            keyboardType="decimal-pad"
            value={customText}
            onChangeText={onCustomChange}
            error={customError}
            autoFocus
          />
        ) : null}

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
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button
          testID="charge"
          title={apiError && !isValidation ? 'Try again' : 'Approve payment'}
          onPress={() => void approve()}
          disabled={!body || !!customError}
          style={styles.approve}
        />
        <Text variant="caption" color={colors.text.tertiary} style={styles.center}>
          Demo processor: no real money moves. Amounts ending in .13 are declined.
        </Text>
      </View>
    </Screen>
  );
}

function Header({ title }: { title: string }) {
  return (
    <View style={styles.header}>
      <Image source={logo} style={styles.logo} resizeMode="contain" accessibilityLabel="Workiz" />
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

function Amount({ total, breakdown }: { total: number; breakdown: string }) {
  return (
    <View style={styles.amount}>
      <Text
        style={styles.total}
        numeric
        adjustsFontSizeToFit
        numberOfLines={1}
        testID="charge-total"
      >
        {formatCents(total)}
      </Text>
      <Text style={styles.breakdown} color={colors.text.secondary}>
        {breakdown}
      </Text>
    </View>
  );
}

function TipButton({
  label,
  selected,
  onPress,
  testID,
  wide,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
  wide?: boolean;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[styles.tipButton, wide && styles.tipButtonWide, selected && styles.tileSelected]}
    >
      <Text style={[styles.tipButtonText, { color: selected ? '#FFFFFF' : colors.accent.blue }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** "$82" for whole dollars, "$82.50" otherwise. */
function shortCents(cents: number): string {
  return cents % 100 === 0 ? `$${(cents / 100).toLocaleString('en-US')}` : formatCents(cents);
}

function methodLine(d: PaymentDraft): string {
  if (d.method === 'card' && d.card) {
    const brand = detectCardBrand(d.card.number);
    return `${brand ? CARD_BRAND_LABELS[brand] : 'Card'} •••• ${cardLast4(d.card.number)}`;
  }
  if (d.method === 'check' && d.check) return `Check #${d.check.checkNumber}`;
  return '';
}

function toRequest(d: PaymentDraft): CreatePaymentRequestInput | null {
  if (!d.amountCents || !d.customerName) return null;
  const amountCents = chargeCents(d);
  if (d.method === 'card' && d.card) {
    return { method: 'card', amountCents, customerName: d.customerName, card: d.card };
  }
  if (d.method === 'check' && d.check) {
    return { method: 'check', amountCents, customerName: d.customerName, check: d.check };
  }
  return null;
}

const TILE_BORDER = '#D5DBDE';

const styles = StyleSheet.create({
  topBar: { paddingHorizontal: spacing.screen },
  body: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xl, gap: spacing.md },
  header: { alignItems: 'center', gap: spacing.xl },
  logo: { width: 112, height: 112 / (579 / 192) },
  title: { fontFamily: fonts.regular, fontSize: 20, color: colors.text.primary },
  amount: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg },
  total: { fontFamily: fonts.bold, fontSize: 56, lineHeight: 68, color: colors.text.primary },
  breakdown: { fontFamily: fonts.regular, fontSize: 17, letterSpacing: 0.5 },
  center: { textAlign: 'center' },
  tipTitle: { marginTop: spacing.xxxl, marginBottom: spacing.sm },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: {
    flex: 1,
    aspectRatio: 1.02,
    borderRadius: radius.square,
    borderWidth: 1.5,
    borderColor: TILE_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  tileSelected: { backgroundColor: colors.accent.blue, borderColor: colors.accent.blue },
  tilePercent: { fontFamily: fonts.semibold, fontSize: 36, lineHeight: 44 },
  tileAmount: { fontFamily: fonts.regular, fontSize: 16 },
  tipRow: { flexDirection: 'row', gap: spacing.md },
  tipButton: {
    flex: 1,
    height: 48,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: TILE_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipButtonWide: { flex: 1.6 },
  tipButtonText: { fontFamily: fonts.semibold, fontSize: 15 },
  errorBox: {
    backgroundColor: colors.pill.danger.bg,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  footer: { paddingHorizontal: spacing.screen, paddingTop: spacing.md, gap: spacing.sm },
  approve: { borderRadius: radius.card, height: 64 },
  processing: { flex: 1, paddingHorizontal: spacing.screen, alignItems: 'center' },
  art: { marginTop: spacing.xxxl, marginBottom: spacing.xl },
  processingNote: { marginTop: spacing.sm, maxWidth: 300 },
});
