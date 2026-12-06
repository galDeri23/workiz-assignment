import type { StatsResponse } from '@workiz/shared';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import {
  Menu,
  ReceiptText,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  WifiOff,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useStats } from '@/lib/api/queries';
import { useDrawer } from '@/lib/drawer';
import { formatCents, formatPercent, formatUpdatedAgo } from '@/lib/format';
import { goalProgress, trend, type Trend } from '@/lib/stats';
import { colors, sizes, spacing } from '@/theme';
import {
  AppHeader,
  Card,
  Confetti,
  EmptyState,
  GoalRing,
  headerIcon,
  LoadingState,
  PaymentCard,
  Screen,
  StatRow,
  Text,
  WeekChart,
} from '@/ui';

export default function HomeScreen() {
  const { openDrawer } = useDrawer();
  const { data, error, isPending, isRefetching, refetch, dataUpdatedAt } = useStats();

  // Fresh numbers whenever Home comes back into view (e.g. after a payment).
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const burstKey = useGoalCelebration(data);

  return (
    <Screen>
      <AppHeader
        title="Payments"
        subtitle="Hey Tech, here's your day"
        left={{ icon: <Menu {...headerIcon} />, onPress: openDrawer, label: 'Open menu' }}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
      >
        {data ? (
          <Dashboard stats={data} updatedAt={dataUpdatedAt} onRefresh={() => void refetch()} />
        ) : isPending ? (
          <LoadingState label="Loading your day…" />
        ) : (
          <EmptyState
            icon={WifiOff}
            title="Couldn't load your numbers"
            message={error?.message}
            action={{ title: 'Try again', onPress: () => void refetch() }}
          />
        )}
      </ScrollView>
      <Confetti burstKey={burstKey} />
    </Screen>
  );
}

/** Fires a confetti burst + haptic when today's total crosses the goal while the app is open. */
function useGoalCelebration(stats: StatsResponse | undefined) {
  const [burstKey, setBurstKey] = useState(0);
  const wasReached = useRef<boolean | null>(null);
  const reached = stats
    ? goalProgress(stats.today.collectedCents, stats.dailyGoalCents).reached
    : null;

  useEffect(() => {
    if (reached === null) return;
    if (wasReached.current === false && reached) {
      setBurstKey((k) => k + 1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    wasReached.current = reached;
  }, [reached]);

  return burstKey;
}

function Dashboard({
  stats,
  updatedAt,
  onRefresh,
}: {
  stats: StatsResponse;
  updatedAt: number;
  onRefresh: () => void;
}) {
  const goal = goalProgress(stats.today.collectedCents, stats.dailyGoalCents);
  const todayTrend = trend(stats.today.collectedCents, stats.today.previousCollectedCents);
  const weekTrend = trend(stats.last7Days.collectedCents, stats.last7Days.previousCollectedCents);
  const { cardCents, checkCents } = stats.methodSplit;
  const splitTotal = cardCents + checkCents;

  return (
    <>
      {/* Today */}
      <Card>
        <View style={styles.todayRow}>
          <View style={styles.flex}>
            <Text variant="overline" color={colors.text.overline}>
              Collected today
            </Text>
            <Text variant="display" numeric adjustsFontSizeToFit numberOfLines={1}>
              {formatCents(stats.today.collectedCents)}
            </Text>
            <Text color={colors.text.secondary}>
              {stats.today.count} {stats.today.count === 1 ? 'payment' : 'payments'}
            </Text>
            <TrendLine value={todayTrend} suffix="vs. yesterday" />
          </View>
          <GoalRing
            fill={goal.fill}
            label={formatPercent(goal.ratio)}
            caption={`of ${formatCents(stats.dailyGoalCents).replace('.00', '')}`}
          />
        </View>
        <View style={styles.goalNote}>
          <Text variant="caption" color={colors.text.secondary}>
            {goal.reached
              ? 'Daily goal reached. Nice work! 🎉'
              : `${formatCents(goal.remainingCents)} to reach today's goal`}
          </Text>
        </View>
      </Card>

      {/* Last 7 days */}
      <Card>
        <View style={styles.cardHead}>
          <View style={styles.flex}>
            <Text variant="title">Last 7 days</Text>
            <TrendLine value={weekTrend} suffix="vs. previous 7 days" />
          </View>
          <Text variant="h2" numeric>
            {formatCents(stats.last7Days.collectedCents)}
          </Text>
        </View>
        <WeekChart days={stats.daily} goalCents={stats.dailyGoalCents} />
      </Card>

      {/* Dashboard */}
      <Card>
        <View style={[styles.cardHead, styles.dashHead]}>
          <View style={styles.flex}>
            <Text variant="title">Dashboard</Text>
            <Text variant="caption" color={colors.text.secondary}>
              Last 7 days · {formatUpdatedAgo(updatedAt)}
            </Text>
          </View>
          <Pressable
            onPress={onRefresh}
            accessibilityRole="button"
            accessibilityLabel="Refresh"
            hitSlop={12}
          >
            <RefreshCw
              color={colors.text.primary}
              size={sizes.iconSmall}
              strokeWidth={sizes.iconStroke}
            />
          </Pressable>
        </View>
        {splitTotal > 0 ? (
          <View
            style={styles.splitBar}
            accessible
            accessibilityLabel={`Card ${formatPercent(cardCents / splitTotal)}, check ${formatPercent(checkCents / splitTotal)}`}
          >
            <View style={{ flex: cardCents, backgroundColor: colors.dot.blue }} />
            <View style={{ flex: checkCents, backgroundColor: colors.dot.orange }} />
          </View>
        ) : null}
        <StatRow
          dot={colors.dot.green}
          label="Collected"
          value={formatCents(stats.last7Days.collectedCents)}
        />
        <StatRow
          dot={colors.dot.blue}
          label="Card"
          value={`${formatCents(cardCents)}${splitTotal ? `  ·  ${formatPercent(cardCents / splitTotal)}` : ''}`}
        />
        <StatRow
          dot={colors.dot.orange}
          label="Check"
          value={`${formatCents(checkCents)}${splitTotal ? `  ·  ${formatPercent(checkCents / splitTotal)}` : ''}`}
        />
        <StatRow
          dot={colors.dot.yellow}
          label="Successful payments"
          value={String(stats.last7Days.count)}
        />
        <StatRow
          dot={colors.dot.purple}
          label="Success rate"
          value={stats.successRate === null ? '—' : formatPercent(stats.successRate)}
          last
        />
      </Card>

      {/* Latest payments */}
      <View style={styles.sectionHead}>
        <Text variant="h2">Latest payments</Text>
        {stats.recent.length > 0 ? (
          <Pressable
            onPress={() => router.navigate('/payments')}
            hitSlop={8}
            accessibilityRole="link"
          >
            <Text color={colors.text.link}>See all</Text>
          </Pressable>
        ) : null}
      </View>
      {stats.recent.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No payments yet"
          message="Payments you collect will show up here."
          action={{ title: 'Add payment', onPress: () => router.push('/add-payment') }}
        />
      ) : (
        stats.recent.map((p) => <PaymentCard key={p.id} payment={p} />)
      )}
    </>
  );
}

function TrendLine({ value, suffix }: { value: Trend; suffix: string }) {
  if (value.direction === 'flat') {
    return (
      <Text variant="caption" color={colors.text.secondary}>
        Same as {suffix.replace('vs. ', '')}
      </Text>
    );
  }
  const up = value.direction === 'up';
  const color = up ? colors.pill.success.fg : colors.pill.danger.fg;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <View style={styles.trend}>
      <Icon color={color} size={16} strokeWidth={2} />
      <Text variant="caption" color={color} numeric>
        {value.pct === null ? 'Up' : `${value.pct}%`}
      </Text>
      <Text variant="caption" color={colors.text.secondary}>
        {suffix}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.screen, gap: spacing.lg, paddingBottom: 120 },
  flex: { flex: 1 },
  todayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  goalNote: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border.divider,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  dashHead: {
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.text.primary,
    marginBottom: spacing.md,
  },
  splitBar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  trend: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
});
