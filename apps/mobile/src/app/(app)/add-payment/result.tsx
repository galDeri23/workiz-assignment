import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Check, X } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCents, formatPaymentTime, methodDetail, shortId } from '@/lib/format';
import { usePaymentDraft } from '@/lib/payment-draft';
import { colors, spacing } from '@/theme';
import { Button, Card, Screen, Text } from '@/ui';

/** Success or decline. Declined payments are stored too, so they show in Reports. */
export default function ResultScreen() {
  const insets = useSafeAreaInsets();
  const { draft, startNewAttempt } = usePaymentDraft();
  const payment = draft.result;
  const ok = payment?.status === 'succeeded';
  const scale = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    if (!payment) return;
    void Haptics.notificationAsync(
      ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error,
    );
    Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  }, [payment, ok, scale]);

  if (!payment) return null;

  const done = () => router.dismissTo('/');

  return (
    <Screen>
      <View style={[styles.body, { paddingTop: insets.top + spacing.xxxl }]}>
        <Animated.View
          style={[
            styles.badge,
            { backgroundColor: ok ? colors.pill.success.bg : colors.pill.danger.bg },
            { transform: [{ scale }] },
          ]}
        >
          {ok ? (
            <Check color={colors.pill.success.fg} size={48} strokeWidth={2.5} />
          ) : (
            <X color={colors.pill.danger.fg} size={48} strokeWidth={2.5} />
          )}
        </Animated.View>

        <Text variant="h1" style={styles.center} testID="result-title">
          {ok ? 'Payment successful' : 'Payment declined'}
        </Text>
        <Text variant="display" numeric style={styles.center}>
          {formatCents(payment.amountCents)}
        </Text>
        {!ok && payment.failureReason ? (
          <Text color={colors.pill.danger.fg} style={styles.center}>
            {payment.failureReason}
          </Text>
        ) : null}

        <Card style={styles.card}>
          <Detail label="Customer" value={payment.customerName} />
          <Detail label="Method" value={methodDetail(payment)} />
          <Detail label="Reference" value={`PAY #${shortId(payment.id)}`} />
          <Detail label="Time" value={formatPaymentTime(payment.createdAt)} last />
        </Card>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        {ok ? (
          <Button title="Done" onPress={done} testID="result-done" />
        ) : (
          <>
            <Button
              title={payment.method === 'card' ? 'Try another card' : 'Scan another check'}
              onPress={() => {
                startNewAttempt();
                router.replace(
                  payment.method === 'card' ? '/add-payment/card' : '/add-payment/check',
                );
              }}
            />
            <Button variant="outline" title="Close" onPress={done} />
          </>
        )}
      </View>
    </Screen>
  );
}

function Detail({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Text color={colors.text.secondary}>{label}</Text>
      <Text variant="bodyStrong" style={styles.value} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.screen, gap: spacing.sm },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  center: { textAlign: 'center' },
  card: { alignSelf: 'stretch', marginTop: spacing.xl, paddingVertical: spacing.sm },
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
  footer: { paddingHorizontal: spacing.screen, gap: spacing.sm },
});
