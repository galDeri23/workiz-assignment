import { zodResolver } from '@hookform/resolvers/zod';
import {
  CARD_BRAND_LABELS,
  CardDetailsSchema,
  cvvLength,
  detectCardBrand,
  formatCardNumber,
  type CardDetailsInput,
} from '@workiz/shared';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Camera, ChevronLeft, ScanLine } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import type { z } from 'zod';
import { formatCents } from '@/lib/format';
import { isUsableExpiry } from '@/lib/ocr/card-parser';
import { formatExpiryInput, onlyDigits } from '@/lib/payment-flow';
import { usePaymentDraft } from '@/lib/payment-draft';
import { colors, radius, sizes, spacing } from '@/theme';
import {
  AppHeader,
  Button,
  FormScreen,
  lightHeaderIcon,
  Pill,
  Screen,
  Text,
  TextField,
} from '@/ui';

type FormOutput = z.output<typeof CardDetailsSchema>;

/** Card details, validated live with the same rules the server runs (DECISIONS A2). */
export default function CardDetailsScreen() {
  const { draft, update, scannedCard, setScannedCard } = usePaymentDraft();
  const [scanned, setScanned] = useState(false);
  const focused = useIsFocused();
  const { scan } = useLocalSearchParams<{ scan?: string }>();
  // "Scan card" on Collect payment: open the scanner right away (once).
  useEffect(() => {
    if (scan === '1') router.push('/add-payment/scan-card');
  }, [scan]);
  const [focusNext, setFocusNext] = useState<'cvv' | 'expiry' | null>(null);
  const expiryRef = useRef<TextInputInstance>(null);
  const cvvRef = useRef<TextInputInstance>(null);
  const nameRef = useRef<TextInputInstance>(null);

  const { control, handleSubmit, formState, getValues, setValue } = useForm<
    CardDetailsInput,
    unknown,
    FormOutput
  >({
    resolver: zodResolver(CardDetailsSchema),
    mode: 'onTouched',
    defaultValues: draft.card ?? { number: '', expiry: '', cvv: '', cardholderName: '' },
  });
  const number = useWatch({ control, name: 'number' });
  const brand = detectCardBrand(number);
  const errors = formState.errors;

  // Back from the scanner (once this screen is on top again): fill what it read,
  // then move to what it can't read (the CVV).
  useEffect(() => {
    if (!scannedCard || !focused) return;
    const opts = { shouldValidate: true, shouldDirty: true, shouldTouch: true };
    if (scannedCard.number) setValue('number', scannedCard.number, opts);
    if (scannedCard.expiry) setValue('expiry', scannedCard.expiry, opts);
    if (scannedCard.cardholderName) setValue('cardholderName', scannedCard.cardholderName, opts);
    setFocusNext(isUsableExpiry(scannedCard.expiry) ? 'cvv' : 'expiry');
    setScanned(true);
    setScannedCard(null);
  }, [scannedCard, focused, setScannedCard, setValue]);

  // Separate from the effect above, which re-runs when it clears the scan.
  useEffect(() => {
    if (!focusNext) return;
    const timer = setTimeout(() => {
      (focusNext === 'cvv' ? cvvRef : expiryRef).current?.focus();
      setFocusNext(null);
    }, 400);
    return () => clearTimeout(timer);
  }, [focusNext]);

  const onContinue = handleSubmit(() => {
    // Keep what was typed; the server parses and normalizes it again.
    update({ card: getValues() });
    router.push('/add-payment/review');
  });

  return (
    <Screen white>
      <AppHeader
        variant="light"
        title="Card details"
        left={{
          icon: <ChevronLeft {...lightHeaderIcon} />,
          onPress: () => router.back(),
          label: 'Back',
        }}
      />
      <FormScreen
        footer={
          <Button title="Continue" onPress={() => void onContinue()} testID="card-continue" />
        }
      >
        <View style={styles.summary}>
          <Text color={colors.text.secondary}>{draft.customerName}</Text>
          <Text variant="bodyStrong" numeric>
            {draft.amountCents ? formatCents(draft.amountCents) : ''}
          </Text>
        </View>

        <Button
          title="Scan card"
          variant="outline"
          icon={<Camera size={sizes.iconSmall} color={colors.text.primary} strokeWidth={2} />}
          onPress={() => router.push('/add-payment/scan-card')}
          testID="card-scan"
        />

        {scanned ? (
          <View style={styles.notice} accessibilityLiveRegion="polite" testID="scan-notice">
            <ScanLine size={sizes.iconSmall} color={colors.pill.info.fg} strokeWidth={2} />
            <Text variant="caption" color={colors.text.primary} style={styles.flex}>
              Card scanned. Check the details and enter the CVV from the back of the card.
            </Text>
          </View>
        ) : (
          <Text variant="caption" color={colors.text.tertiary} style={styles.or}>
            or enter the details
          </Text>
        )}

        <Controller
          control={control}
          name="number"
          render={({ field }) => (
            <TextField
              testID="card-number"
              label="Card number"
              placeholder="1234 5678 9012 3456"
              keyboardType="number-pad"
              autoComplete="cc-number"
              textContentType="creditCardNumber"
              maxLength={23}
              value={field.value}
              onChangeText={(t) => field.onChange(formatCardNumber(t))}
              onBlur={field.onBlur}
              onSubmitEditing={() => expiryRef.current?.focus()}
              error={errors.number?.message}
              trailing={brand ? <Pill tone="info">{CARD_BRAND_LABELS[brand]}</Pill> : null}
            />
          )}
        />

        <View style={styles.row}>
          <View style={styles.flex}>
            <Controller
              control={control}
              name="expiry"
              render={({ field }) => (
                <TextField
                  ref={expiryRef}
                  testID="card-expiry"
                  label="Expiry"
                  placeholder="MM/YY"
                  keyboardType="number-pad"
                  autoComplete="cc-exp"
                  maxLength={5}
                  value={field.value}
                  onChangeText={(t) => {
                    const next = formatExpiryInput(t, field.value);
                    field.onChange(next);
                    if (next.length === 5) cvvRef.current?.focus();
                  }}
                  onBlur={field.onBlur}
                  error={errors.expiry?.message}
                />
              )}
            />
          </View>
          <View style={styles.flex}>
            <Controller
              control={control}
              name="cvv"
              render={({ field }) => (
                <TextField
                  ref={cvvRef}
                  testID="card-cvv"
                  label="CVV"
                  placeholder={brand === 'amex' ? '4 digits' : '3 digits'}
                  keyboardType="number-pad"
                  autoComplete="cc-csc"
                  secureTextEntry
                  maxLength={cvvLength(brand)}
                  value={field.value}
                  onChangeText={(t) => field.onChange(onlyDigits(t))}
                  onBlur={field.onBlur}
                  onSubmitEditing={() => nameRef.current?.focus()}
                  error={errors.cvv?.message}
                />
              )}
            />
          </View>
        </View>

        <Controller
          control={control}
          name="cardholderName"
          render={({ field }) => (
            <TextField
              ref={nameRef}
              testID="card-name"
              label="Name on card"
              placeholder="JANE DOE"
              autoCapitalize="characters"
              autoComplete="cc-name"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              returnKeyType="done"
              onSubmitEditing={() => void onContinue()}
              error={errors.cardholderName?.message}
            />
          )}
        />

        <Text variant="caption" color={colors.text.tertiary}>
          Card details are sent securely and never stored on this device. Only the last 4 digits are
          kept with the payment.
        </Text>
      </FormScreen>
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', justifyContent: 'space-between' },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  or: { textAlign: 'center' },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.square,
    backgroundColor: colors.pill.info.bg,
  },
});
