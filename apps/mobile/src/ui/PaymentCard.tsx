import type { Payment } from '@workiz/shared';
import { StyleSheet, View } from 'react-native';
import { formatCents, formatPaymentTime, methodDetail, shortId } from '@/lib/format';
import { colors, spacing } from '@/theme';
import { Card } from './Card';
import { Pill } from './Pill';
import { Text } from './Text';

/**
 * Schedule-card pattern from the Workiz app: blue accent bar, an overline
 * (PAY #ID │ CARD), the customer, then amount and status pills (DESIGN_SYSTEM §7).
 */
export function PaymentCard({ payment }: { payment: Payment }) {
  const failed = payment.status === 'failed';
  return (
    <Card accent style={styles.card}>
      <View style={styles.overline}>
        <Text variant="overline" color={colors.accent.blue}>
          PAY #{shortId(payment.id)}
        </Text>
        <View style={styles.sep} />
        <Text variant="overline" color={colors.text.overline}>
          {payment.method}
        </Text>
      </View>
      <View style={styles.main}>
        <View style={styles.flex}>
          <Text variant="title" numberOfLines={1}>
            {payment.customerName}
          </Text>
          <Text variant="caption" color={colors.text.secondary}>
            {methodDetail(payment)} · {formatPaymentTime(payment.createdAt)}
          </Text>
        </View>
        <View style={styles.right}>
          <Pill>{formatCents(payment.amountCents)}</Pill>
          <Pill tone={failed ? 'danger' : 'success'}>{failed ? 'Declined' : 'Paid'}</Pill>
        </View>
      </View>
      {failed && payment.failureReason ? (
        <Text variant="caption" color={colors.pill.danger.fg}>
          {payment.failureReason}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, paddingLeft: spacing.xl, gap: spacing.sm },
  overline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sep: { width: 1, height: 12, backgroundColor: colors.border.divider },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  right: { alignItems: 'flex-end', gap: spacing.xs },
});
