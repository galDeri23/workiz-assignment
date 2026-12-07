import type { StatsResponse } from '@workiz/shared';
import { CircleCheck, ChevronRight, Gauge, TrendingDown, TrendingUp } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatCents, formatPercent } from '@/lib/format';
import { outlookText } from '@/lib/insights';
import { goalProgress, trend } from '@/lib/stats';
import { colors, fonts, radius, spacing } from '@/theme';
import { GoalRing } from './GoalRing';
import { Text } from './Text';

/**
 * Home's one big card: today's total against the goal, how it compares with yesterday,
 * and where the day is heading. Every "today" number on Home lives here, once.
 */
export function TodayHero({ stats, onPress }: { stats: StatsResponse; onPress: () => void }) {
  const { collectedCents, count, previousCollectedCents } = stats.today;
  const goal = goalProgress(collectedCents, stats.dailyGoalCents);
  const t = trend(collectedCents, previousCollectedCents);
  const outlook = outlookText(stats);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Today: ${formatCents(collectedCents)} of ${formatCents(stats.dailyGoalCents)} goal, ${formatPercent(goal.ratio)}. ${outlook}. Open payments`}
      testID="today-hero"
    >
      <View style={styles.top}>
        <View style={styles.flex}>
          <Text variant="caption" color={colors.text.secondary} style={styles.overline}>
            TODAY
          </Text>
          <Text style={styles.amount} numeric numberOfLines={1} adjustsFontSizeToFit>
            {formatCents(collectedCents)}
          </Text>
          <Text variant="caption" color={colors.text.secondary}>
            of {formatCents(stats.dailyGoalCents).replace('.00', '')} goal · {count}{' '}
            {count === 1 ? 'payment' : 'payments'}
          </Text>
        </View>
        <View style={styles.ring}>
          <GoalRing fill={goal.fill} label="" caption="" size={64} stroke={6} />
          <Text style={styles.ringLabel} numeric>
            {formatPercent(goal.ratio)}
          </Text>
        </View>
      </View>

      {collectedCents > 0 || previousCollectedCents > 0 ? (
        <View style={styles.trendRow}>
          <TrendChip direction={t.direction} pct={t.pct} />
          <Text variant="caption" color={colors.text.tertiary}>
            vs. yesterday at this time
          </Text>
        </View>
      ) : null}

      <View style={styles.outlook}>
        {goal.reached ? (
          <CircleCheck size={18} color={colors.done.fg} strokeWidth={2} />
        ) : (
          <Gauge size={18} color={colors.text.secondary} strokeWidth={2} />
        )}
        <Text
          variant="caption"
          style={styles.flex}
          color={goal.reached ? colors.done.fg : colors.text.secondary}
          testID="today-outlook"
        >
          {outlook}
        </Text>
        <ChevronRight size={20} color={colors.text.tertiary} strokeWidth={2} />
      </View>
    </Pressable>
  );
}

export function TrendChip({
  direction,
  pct,
}: {
  direction: 'up' | 'down' | 'flat';
  pct: number | null;
}) {
  const tone =
    direction === 'up'
      ? colors.pill.success
      : direction === 'down'
        ? colors.pill.danger
        : colors.pill.neutral;
  const Icon = direction === 'down' ? TrendingDown : TrendingUp;
  return (
    <View style={[styles.chip, { backgroundColor: tone.bg }]}>
      {direction !== 'flat' ? <Icon size={14} color={tone.fg} strokeWidth={2.5} /> : null}
      <Text style={[styles.chipText, { color: tone.fg }]}>
        {direction === 'flat' ? 'Same' : pct === null ? 'Up' : `${pct}%`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bg.card,
    borderRadius: radius.card,
    padding: spacing.lg,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border.divider,
    boxShadow: '0 1px 3px rgba(59, 75, 82, 0.06)',
  },
  pressed: { opacity: 0.92 },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  overline: { fontFamily: fonts.medium, letterSpacing: 0.6 },
  amount: {
    fontFamily: fonts.semibold,
    fontSize: 28,
    lineHeight: 36,
    color: colors.text.primary,
    marginTop: 2,
  },
  ring: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  ringLabel: {
    position: 'absolute',
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.text.primary,
  },
  trendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },
  outlook: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border.divider,
  },
});
