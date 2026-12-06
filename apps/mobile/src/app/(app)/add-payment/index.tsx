import { CustomerNameSchema, parseAmount } from '@workiz/shared';
import { router } from 'expo-router';
import { CreditCard, FileText, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { sanitizeAmountInput } from '@/lib/payment-flow';
import { usePaymentDraft } from '@/lib/payment-draft';
import { colors, fonts, radius, spacing } from '@/theme';
import {
  AppHeader,
  BottomSheet,
  Button,
  FormScreen,
  headerIcon,
  Screen,
  SheetRow,
  Text,
  TextField,
} from '@/ui';

/** Step 1: amount and customer, then pick card or check in a bottom sheet. */
export default function PaymentDetailsScreen() {
  const { draft, update } = usePaymentDraft();
  const [amount, setAmount] = useState(
    draft.amountCents ? (draft.amountCents / 100).toFixed(2) : '',
  );
  const [customer, setCustomer] = useState(draft.customerName);
  const [errors, setErrors] = useState<{ amount?: string; customer?: string }>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const amountRef = useRef<TextInputInstance>(null);
  const customerRef = useRef<TextInputInstance>(null);

  const onContinue = () => {
    const parsedAmount = parseAmount(amount);
    const parsedName = CustomerNameSchema.safeParse(customer);
    const next = {
      amount: parsedAmount.ok ? undefined : parsedAmount.error,
      customer: parsedName.success ? undefined : parsedName.error.issues[0]?.message,
    };
    setErrors(next);
    if (!parsedAmount.ok || !parsedName.success) {
      (next.amount ? amountRef : customerRef).current?.focus();
      return;
    }
    update({ amountCents: parsedAmount.cents, customerName: parsedName.data });
    setSheetOpen(true);
  };

  const choose = (method: 'card' | 'check') => {
    setSheetOpen(false);
    update({ method });
    router.push(method === 'card' ? '/add-payment/card' : '/add-payment/check');
  };

  return (
    <Screen>
      <AppHeader
        title="New payment"
        left={{ icon: <X {...headerIcon} />, onPress: () => router.back(), label: 'Close' }}
      />
      <FormScreen
        footer={<Button title="Continue" onPress={onContinue} testID="details-continue" />}
      >
        <Pressable
          onPress={() => amountRef.current?.focus()}
          style={[styles.amountBox, errors.amount ? styles.amountBoxError : null]}
          accessibilityLabel="Amount"
        >
          <Text variant="overline" color={colors.text.overline}>
            Amount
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
              placeholderTextColor={colors.text.tertiary}
              keyboardType="decimal-pad"
              returnKeyType="next"
              onSubmitEditing={() => customerRef.current?.focus()}
              autoFocus
              style={styles.amountInput}
              accessibilityLabel="Amount in dollars"
            />
          </View>
          <Text variant="caption" color={errors.amount ? colors.accent.red : colors.text.secondary}>
            {errors.amount ?? 'USD · up to $100,000.00'}
          </Text>
        </Pressable>

        <TextField
          ref={customerRef}
          testID="customer-input"
          label="Customer name"
          placeholder="e.g. Dana Levi"
          value={customer}
          onChangeText={(t) => {
            setCustomer(t);
            if (errors.customer) setErrors((e) => ({ ...e, customer: undefined }));
          }}
          autoCapitalize="words"
          autoComplete="name"
          returnKeyType="done"
          onSubmitEditing={onContinue}
          error={errors.customer}
        />
      </FormScreen>

      <BottomSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Payment method">
        <SheetRow
          testID="method-card"
          icon={CreditCard}
          title="Credit card"
          subtitle="Scan the card or enter it manually"
          onPress={() => choose('card')}
        />
        <SheetRow
          testID="method-check"
          icon={FileText}
          title="Check"
          subtitle="Scan the check with the camera"
          onPress={() => choose('check')}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  amountBox: {
    backgroundColor: colors.bg.card,
    borderRadius: radius.card,
    padding: spacing.xl,
    gap: spacing.xs,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  amountBoxError: { borderColor: colors.accent.red },
  amountRow: { flexDirection: 'row', alignItems: 'center' },
  currency: { fontFamily: fonts.bold, fontSize: 40, lineHeight: 52, color: colors.text.primary },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontSize: 40,
    lineHeight: 52,
    color: colors.text.primary,
    paddingVertical: 0,
    marginLeft: spacing.xs,
  },
});
