import type { StatsResponse } from '@workiz/shared';
import { StyleSheet, View } from 'react-native';
import { formatCents } from '@/lib/format';
import { trend } from '@/lib/stats';
import { colors, fonts, spacing } from '@/theme';
import { Card } from './Card';
import { Text } from './Text';
import { TrendChip } from './TodayHero';
import { WeekChart } from './WeekChart';

/** The last 7 days at a glance: total, trend against the week before, and the daily bars. */
export function WeekSummary({ stats }: { stats: StatsResponse }) {
  const week = stats.last7Days;
  const t = trend(week.collectedCents, week.previousCollectedCents);
  return (
    <Card>
      <View testID="week-summary">
        <View style={styles.head}>
          <View style={styles.flex}>
            <Text style={styles.amount} numeric>
              {formatCents(week.collectedCents)}
            </Text>
          </View>
          <View style={styles.trend}>
            <TrendChip direction={t.direction} pct={t.pct} />
            <Text variant="caption" color={colors.text.tertiary}>
              vs. previous 7 days
            </Text>
          </View>
        </View>
        <Text color={colors.text.secondary} style={styles.sub}>
          {week.count} {week.count === 1 ? 'payment' : 'payments'}
        </Text>
        <View style={styles.chart}>
          <WeekChart days={stats.daily} goalCents={stats.dailyGoalCents} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  amount: { fontFamily: fonts.semibold, fontSize: 26, lineHeight: 34, color: colors.text.primary },
  trend: { alignItems: 'flex-end', gap: 4, paddingTop: spacing.xs },
  sub: { marginTop: 2 },
  chart: { marginTop: spacing.lg },
});
