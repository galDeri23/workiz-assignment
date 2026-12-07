import type { Payment } from '@workiz/shared';
import { Check, CircleCheck, CircleX, Clock } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { formatCents, formatPaymentTime, methodDetail, shortId } from '@/lib/format';
import { colors, fonts, radius, spacing } from '@/theme';
import type { ScreenPoint } from './Confetti';
import { Text } from './Text';

/** Lets the scroll to the card finish before measuring where it is. */
const MEASURE_DELAY_MS = 420;

/**
 * A payment in the Workiz "Upcoming work" job-card style: overline (PAY #ID │ METHOD │
 * time), customer, method, amount and time boxes, status. `done` covers it in soft
 * green with "DONE", as Workiz does for a finished job, and reports where it is on
 * screen (`onDone`) so the confetti can burst out of it.
 */
export function PaymentTile({
  payment,
  width,
  done,
  onDone,
}: {
  payment: Payment;
  width: number;
  done?: boolean;
  onDone?: (center: ScreenPoint) => void;
}) {
  const failed = payment.status === 'failed';
  const doneOpacity = useRef(new Animated.Value(0)).current;
  const doneScale = useRef(new Animated.Value(0.6)).current;
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    Animated.timing(doneOpacity, {
      toValue: done ? 1 : 0,
      duration: done ? 350 : 600,
      useNativeDriver: true,
    }).start();
    if (!done) return;
    doneScale.setValue(0.6);
    Animated.spring(doneScale, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      cardRef.current?.measureInWindow((x, y, w, h) =>
        onDoneRef.current?.({ x: x + w / 2, y: y + h / 2 }),
      );
    }, MEASURE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [done, doneOpacity, doneScale]);

  const time = formatPaymentTime(payment.createdAt);
  return (
    <View ref={cardRef} style={[styles.card, { width }]} testID={`tile-${payment.id}`}>
      <View style={styles.overline}>
        <Text style={styles.over} color={colors.accent.blue}>
          PAY #{shortId(payment.id)}
        </Text>
        <View style={styles.sep} />
        <Text style={styles.over} color={colors.text.overline}>
          {payment.method.toUpperCase()}
        </Text>
        <View style={styles.sep} />
        <Text style={styles.over} color={colors.dot.orange} numberOfLines={1}>
          {time.split(',')[0]!.toUpperCase()}
        </Text>
      </View>

      <Text style={styles.customer} numberOfLines={1}>
        {payment.customerName}
      </Text>
      <Text style={styles.method} color={colors.text.secondary} numberOfLines={1}>
        {methodDetail(payment)}
      </Text>

      <View style={styles.boxes}>
        <View style={[styles.box, styles.amountBox]}>
          <Text style={styles.amount} numeric numberOfLines={1}>
            {formatCents(payment.amountCents)}
          </Text>
        </View>
        <View style={[styles.box, styles.timeBox]}>
          <Clock size={18} color={colors.pill.purple.fg} strokeWidth={1.75} />
          <Text style={styles.time} color={colors.pill.purple.fg} numberOfLines={1}>
            {time.split(', ')[1] ?? time}
          </Text>
        </View>
      </View>

      <View style={styles.status}>
        {failed ? (
          <CircleX size={18} color={colors.pill.danger.fg} strokeWidth={1.75} />
        ) : (
          <CircleCheck size={18} color={colors.pill.success.fg} strokeWidth={1.75} />
        )}
        <Text
          color={failed ? colors.pill.danger.fg : colors.text.secondary}
          numberOfLines={1}
          style={styles.flex}
        >
          {failed ? (payment.failureReason ?? 'Declined') : 'Paid'}
        </Text>
      </View>

      <Animated.View
        pointerEvents="none"
        style={[styles.done, { opacity: doneOpacity }]}
        accessibilityElementsHidden={!done}
      >
        <Animated.View style={[styles.doneMark, { transform: [{ scale: doneScale }] }]}>
          <View style={styles.doneBadge}>
            <Check size={26} color={colors.done.fg} strokeWidth={3} />
          </View>
          <Text style={styles.doneText}>DONE</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bg.card,
    borderRadius: radius.card,
    padding: spacing.xl,
    gap: spacing.xs,
    overflow: 'hidden',
    boxShadow: '0 2px 8px rgba(59, 75, 82, 0.08)',
  },
  overline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  over: { fontFamily: fonts.semibold, fontSize: 13, letterSpacing: 0.3 },
  sep: { width: 1, height: 18, backgroundColor: colors.border.divider },
  customer: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    lineHeight: 28,
    color: colors.text.primary,
  },
  method: { fontFamily: fonts.regular, fontSize: 16 },
  boxes: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  box: {
    height: 44,
    borderRadius: radius.input,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  amountBox: { backgroundColor: colors.bg.segment, minWidth: 110 },
  amount: { fontFamily: fonts.bold, fontSize: 17, color: colors.text.primary },
  timeBox: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.pill.purple.bg,
  },
  time: { fontFamily: fonts.regular, fontSize: 16 },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  flex: { flex: 1 },
  done: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.done.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneText: {
    fontFamily: fonts.medium,
    fontSize: 52,
    // Android clips text to its line box; Poppins needs ~1.3× the size.
    lineHeight: 68,
    letterSpacing: 6,
    color: colors.done.fg,
  },
  doneMark: { alignItems: 'center', gap: spacing.xs },
  doneBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: colors.done.fg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
