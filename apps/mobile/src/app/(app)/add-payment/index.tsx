import { CustomerNameSchema, parseAmount } from '@workiz/shared';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Banknote,
  ChevronRight,
  Coins,
  CreditCard,
  Pencil,
  SunMedium,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { useCustomers } from '@/lib/api/queries';
import { sanitizeAmountInput } from '@/lib/payment-flow';
import { usePaymentDraft } from '@/lib/payment-draft';
import { colors, fonts, spacing } from '@/theme';
import { AppHeader, Button, CustomerPicker, FormScreen, lightHeaderIcon, Screen, Text } from '@/ui';

type Next = 'scan' | 'manual' | 'check';

/**
 * Step 1, styled after Workiz "Collect payment": the amount due and the customer,
 * then how to pay. Methods this demo doesn't support are shown, but disabled.
 */
export default function CollectPaymentScreen() {
  const { draft, update } = usePaymentDraft();
  // Retry from Home's "left on the table" opens with the declined payment filled in.
  const prefill = useLocalSearchParams<{ amount?: string; customer?: string }>();
  const prefillCents = Number(prefill.amount);
  const [amount, setAmount] = useState(
    draft.amountCents
      ? (draft.amountCents / 100).toFixed(2)
      : prefillCents > 0
        ? (prefillCents / 100).toFixed(2)
        : '',
  );
  const [customer, setCustomer] = useState(draft.customerName || (prefill.customer ?? ''));
  // Returning customers to pick from; the field still works if this fails.
  const { data: customers } = useCustomers();
  const [errors, setErrors] = useState<{ amount?: string; customer?: string }>({});
  const amountRef = useRef<TextInputInstance>(null);
  const customerRef = useRef<TextInputInstance>(null);

  const go = (next: Next) => {
    const parsedAmount = parseAmount(amount);
    const parsedName = CustomerNameSchema.safeParse(customer);
    const nextErrors = {
      amount: parsedAmount.ok ? undefined : parsedAmount.error,
      customer: parsedName.success ? undefined : parsedName.error.issues[0]?.message,
    };
    setErrors(nextErrors);
    if (!parsedAmount.ok || !parsedName.success) {
      (nextErrors.amount ? amountRef : customerRef).current?.focus();
      return;
    }
    update({
      amountCents: parsedAmount.cents,
      customerName: parsedName.data,
      method: next === 'check' ? 'check' : 'card',
    });
    if (next === 'check') router.push('/add-payment/check');
    else
      router.push({ pathname: '/add-payment/card', params: next === 'scan' ? { scan: '1' } : {} });
  };

  return (
    <Screen white>
      <AppHeader
        variant="light"
        title="Collect payment"
        left={{ icon: <X {...lightHeaderIcon} />, onPress: () => router.back(), label: 'Close' }}
      />
      <FormScreen>
        <View style={styles.amountBlock}>
          <Text style={styles.amountLabel} color={colors.text.secondary}>
            Amount due
          </Text>
          <View style={styles.amountRow}>
            <Text style={styles.currency}>$</Text>
            <TextInput
              ref={amountRef}
              testID="amount-input"
              value={amount}
              onChangeText={(t) => {
                setAmount(sanitizeAmountInput(t));
                if (errors.amount) setErrors((e) => ({ ...e, amount: undefined }));
              }}
              placeholder="0.00"
              placeholderTextColor={colors.text.overline}
              keyboardType="decimal-pad"
              returnKeyType="next"
              onSubmitEditing={() => customerRef.current?.focus()}
              autoFocus
              style={styles.amountInput}
              accessibilityLabel="Amount due in dollars"
            />
            <Pressable
              onPress={() => amountRef.current?.focus()}
              accessibilityRole="button"
              accessibilityLabel="Edit amount"
              hitSlop={12}
              style={styles.edit}
            >
              <Pencil size={22} color={colors.accent.blue} strokeWidth={1.75} />
              <Text style={styles.editText} color={colors.accent.blue}>
                Edit
              </Text>
            </Pressable>
          </View>
          {errors.amount ? (
            <Text variant="caption" color={colors.accent.red} accessibilityLiveRegion="polite">
              {errors.amount}
            </Text>
          ) : (
            <Text variant="caption" color={colors.text.tertiary}>
              USD · up to $100,000.00
            </Text>
          )}
        </View>

        <CustomerPicker
          inputRef={customerRef}
          value={customer}
          onChange={(t) => {
            setCustomer(t);
            if (errors.customer) setErrors((e) => ({ ...e, customer: undefined }));
          }}
          customers={customers ?? []}
          error={errors.customer}
        />

        <View style={styles.buttons}>
          <Button title="Scan card" onPress={() => go('scan')} testID="pay-scan" />
          <Button
            title="Type card manually"
            variant="outline"
            onPress={() => go('manual')}
            testID="pay-manual"
          />
        </View>

        <View style={styles.or} accessibilityRole="text">
          <View style={styles.orLine} />
          <Text style={styles.orText} color={colors.text.tertiary}>
            OR PAY WITH
          </Text>
          <View style={styles.orLine} />
        </View>

        <View>
          <MethodRow
            icon={SunMedium}
            iconColor={colors.dot.orange}
            title="Sunbit"
            detail="Pay over time"
          />
          <MethodRow icon={CreditCard} title="Card on file" detail="None saved" />
          <MethodRow icon={Coins} title="Cash" />
          <MethodRow icon={Banknote} title="Check" onPress={() => go('check')} testID="pay-check" />
          <MethodRow title="Other payment methods…" last />
        </View>
      </FormScreen>
    </Screen>
  );
}

/** A "pay with" row. Without `onPress` it's shown greyed out: not available in this demo. */
function MethodRow({
  icon: Icon,
  iconColor = colors.accent.blue,
  title,
  detail,
  onPress,
  last,
  testID,
}: {
  icon?: LucideIcon;
  iconColor?: string;
  title: string;
  detail?: string;
  onPress?: () => void;
  last?: boolean;
  testID?: string;
}) {
  const disabled = !onPress;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityHint={disabled ? 'Not available in this demo' : undefined}
      style={({ pressed }) => [
        styles.method,
        !last && styles.methodDivider,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.methodMain, disabled && styles.disabled]}>
        {Icon ? <Icon size={28} color={iconColor} strokeWidth={1.5} /> : null}
        <View style={styles.flex}>
          <Text style={styles.methodTitle}>{title}</Text>
          {disabled ? (
            <Text variant="caption" color={colors.text.tertiary}>
              Not available in this demo
            </Text>
          ) : null}
        </View>
        {detail ? <Text color={colors.text.secondary}>{detail}</Text> : null}
      </View>
      <ChevronRight
        size={26}
        color={disabled ? colors.text.overline : colors.text.primary}
        strokeWidth={1.5}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  amountBlock: { gap: spacing.xs, marginTop: spacing.md },
  amountLabel: { fontFamily: fonts.regular, fontSize: 17 },
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  // Android clips text to its line box. Poppins' "$" reaches above the capitals and
  // below the baseline, so the sign gets a line as tall as the input and keeps the
  // font padding; the input gets no lineHeight, which would clip and shrink digits.
  currency: {
    fontFamily: fonts.bold,
    fontSize: 44,
    lineHeight: 64,
    color: colors.text.primary,
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    height: 64,
    fontFamily: fonts.bold,
    fontSize: 44,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: colors.text.primary,
    paddingVertical: 0,
    paddingHorizontal: 0,
    marginLeft: 4,
  },
  edit: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  editText: { fontFamily: fonts.medium, fontSize: 18 },
  buttons: { gap: spacing.md, marginTop: spacing.md },
  or: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.lg },
  orLine: { flex: 1, height: 1, backgroundColor: colors.border.divider },
  orText: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 1 },
  method: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 72,
    paddingVertical: spacing.md,
  },
  methodDivider: { borderBottomWidth: 1, borderBottomColor: colors.border.divider },
  methodMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  methodTitle: { fontFamily: fonts.regular, fontSize: 17, color: colors.text.primary },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.7 },
});
