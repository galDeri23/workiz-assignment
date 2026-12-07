import type { StatsResponse, Unpaid } from '@workiz/shared';
import { RotateCcw } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatCents, formatPaymentTime } from '@/lib/format';
import { colors, fonts, radius, spacing } from '@/theme';
import { Card } from './Card';
import { Avatar } from './CustomerPicker';
import { Text } from './Text';

const VISIBLE = 3;

/**
 * Declined payments nobody has collected since: the total at stake, and a one-tap retry
 * that opens Collect payment with the customer and amount filled in.
 */
export function UnpaidCard({
  unpaid,
  onRetry,
}: {
  unpaid: StatsResponse['unpaid'];
  onRetry: (item: Unpaid) => void;
}) {
  const shown = unpaid.items.slice(0, VISIBLE);
  const more = unpaid.items.length - shown.length;
  const people = unpaid.items.length;
  return (
    <Card>
      <View testID="unpaid-card">
        <View style={styles.overlineRow}>
          <View style={styles.dot} />
          <Text variant="caption" color={colors.text.secondary} style={styles.overline}>
            NEEDS FOLLOW-UP
          </Text>
        </View>
        <Text style={styles.total} numeric>
          {formatCents(unpaid.totalCents)}
        </Text>
        <Text color={colors.text.secondary}>
          {people} declined {people === 1 ? 'payment' : 'payments'}, not collected since
        </Text>
        <View style={styles.list}>
          {shown.map((item, i) => (
            <View key={item.paymentId} style={[styles.row, i > 0 && styles.divider]}>
              <Avatar name={item.customerName} size={36} />
              <View style={styles.flex}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.customerName}
                </Text>
                <Text variant="caption" color={colors.text.tertiary} numberOfLines={1}>
                  {formatCents(item.amountCents)} · {formatPaymentTime(item.failedAt)}
                </Text>
              </View>
              <Pressable
                onPress={() => onRetry(item)}
                style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Collect ${formatCents(item.amountCents)} from ${item.customerName} again. ${item.failureReason ?? 'Declined'}`}
                testID={`unpaid-retry-${item.customerName}`}
              >
                <RotateCcw size={14} color={colors.text.primary} strokeWidth={2.25} />
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
            </View>
          ))}
        </View>
        {more > 0 ? (
          <Text variant="caption" color={colors.text.tertiary} style={styles.more}>
            +{more} more
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.pill.danger.fg },
  overline: { fontFamily: fonts.medium, letterSpacing: 0.6 },
  total: {
    fontFamily: fonts.semibold,
    fontSize: 22,
    lineHeight: 30,
    color: colors.text.primary,
    marginTop: 2,
  },
  list: { marginTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.divider },
  name: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.text.primary },
  retry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border.input,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  retryText: { fontFamily: fonts.medium, fontSize: 14, color: colors.text.primary },
  pressed: { opacity: 0.7 },
  more: { marginTop: spacing.sm },
});
