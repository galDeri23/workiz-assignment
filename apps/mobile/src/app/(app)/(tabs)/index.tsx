import type { Payment, StatsResponse } from '@workiz/shared';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import {
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronRight,
  Clock,
  Menu,
  ReceiptText,
  Target,
  WifiOff,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useStats } from '@/lib/api/queries';
import { clearCelebration, useCelebratedPayment } from '@/lib/celebration';
import { useDrawer } from '@/lib/drawer';
import { formatCents, formatPercent } from '@/lib/format';
import { goalProgress, trend, type Trend } from '@/lib/stats';
import { colors, fonts, radius, spacing } from '@/theme';
import {
  AppHeader,
  BottomSheet,
  Card,
  Confetti,
  EmptyState,
  GoalRing,
  InsightsSection,
  headerIcon,
  LoadingState,
  PaymentTile,
  Screen,
  SheetRow,
  StatRow,
  Text,
  WeekChart,
} from '@/ui';

type Display = 'today' | 'week';
const DISPLAY_LABELS: Record<Display, string> = { today: 'Today', week: 'Last 7 days' };
const DONE_VISIBLE_MS = 2600;

/** Home, laid out like the Workiz app: greeting, overlapping card, payments carousel, dashboard. */
export default function HomeScreen() {
  const { openDrawer } = useDrawer();
  const { data, error, isPending, isRefetching, refetch, dataUpdatedAt } = useStats();

  // Fresh numbers whenever Home comes back into view (e.g. after a payment).
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const goalBurst = useGoalCelebration(data);
  const { doneId, burst: paymentBurst } = usePaymentCelebration(data);

  return (
    <Screen>
      <AppHeader
        title="Payments"
        left={{ icon: <Menu {...headerIcon} />, onPress: openDrawer, label: 'Open menu' }}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
      >
        <View style={styles.hero}>
          <Text style={styles.greeting} color={colors.text.onDark}>
            Hey Tech, here is your day
          </Text>
          <View style={styles.updated}>
            <Clock size={18} color={colors.text.overline} strokeWidth={1.75} />
            <Text color={colors.text.overline}>
              {data ? `Updated ${updatedTime(dataUpdatedAt)}` : 'Updating…'}
            </Text>
          </View>
        </View>

        {data ? (
          <Dashboard stats={data} doneId={doneId} />
        ) : isPending ? (
          <View style={styles.pad}>
            <LoadingState label="Loading your day…" />
          </View>
        ) : (
          <View style={styles.pad}>
            <EmptyState
              icon={WifiOff}
              title="Couldn't load your numbers"
              message={error?.message}
              action={{ title: 'Try again', onPress: () => void refetch() }}
            />
          </View>
        )}
      </ScrollView>
      <Confetti burstKey={goalBurst + paymentBurst} />
    </Screen>
  );
}

function updatedTime(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Confetti + haptic when today's total crosses the goal while the app is open. */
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

/**
 * After a successful payment: once it shows up in the latest payments, cover its card
 * with "DONE", fire confetti, then let it fade back.
 */
function usePaymentCelebration(stats: StatsResponse | undefined) {
  const celebrated = useCelebratedPayment();
  const [doneId, setDoneId] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const arrived = !!celebrated && !!stats?.recent.some((p) => p.id === celebrated);

  useEffect(() => {
    if (!arrived || !celebrated) return;
    setDoneId(celebrated);
    setBurst((b) => b + 1);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    clearCelebration();
  }, [arrived, celebrated]);

  // Its own effect: clearCelebration() above re-runs that one, which would cancel
  // a timer started there and leave the card green for good.
  useEffect(() => {
    if (!doneId) return;
    const timer = setTimeout(() => setDoneId(null), DONE_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [doneId]);

  return { doneId, burst };
}

function Dashboard({ stats, doneId }: { stats: StatsResponse; doneId: string | null }) {
  const [display, setDisplay] = useState<Display>('today');
  const [pickerOpen, setPickerOpen] = useState(false);
  const goal = goalProgress(stats.today.collectedCents, stats.dailyGoalCents);

  return (
    <>
      {/* Overlaps the header, like Workiz "Needs Attention". */}
      <Pressable
        style={styles.goalCard}
        onPress={() => router.navigate('/payments')}
        accessibilityRole="button"
        accessibilityLabel={`Today's goal ${formatPercent(goal.ratio)}. ${goal.reached ? 'Reached' : `${formatCents(goal.remainingCents)} to go`}. Open reports`}
      >
        <View style={styles.goalIcon}>
          <Target size={22} color={colors.brand.yellowPressed} strokeWidth={2} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.goalTitle} numberOfLines={2}>
            Today's goal{' '}
            <Text style={styles.goalTitle} color={colors.pill.purple.fg}>
              ({formatPercent(goal.ratio)})
            </Text>
          </Text>
          <Text variant="caption" color={colors.text.secondary}>
            {goal.reached
              ? 'Reached. Nice work! 🎉'
              : `${formatCents(goal.remainingCents)} to go of ${formatCents(stats.dailyGoalCents)}`}
          </Text>
        </View>
        <GoalRing fill={goal.fill} label="" caption="" size={40} />
        <ChevronRight size={24} color={colors.text.primary} strokeWidth={2} />
      </Pressable>

      {/* Latest payments */}
      <View style={styles.sectionHead}>
        <Text style={styles.section}>Latest payments</Text>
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
        <View style={styles.pad}>
          <EmptyState
            icon={ReceiptText}
            title="No payments yet"
            message="Payments you collect will show up here."
            action={{ title: 'Add payment', onPress: () => router.push('/add-payment') }}
          />
        </View>
      ) : (
        <PaymentCarousel payments={stats.recent} doneId={doneId} />
      )}

      {/* Dashboard */}
      <View style={styles.sectionHead}>
        <Text style={styles.section}>Dashboard</Text>
        <Pressable
          style={styles.display}
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Display: ${DISPLAY_LABELS[display]}. Change`}
          testID="display-picker"
        >
          <Text color={colors.text.primary}>
            Display: <Text variant="bodyStrong">{DISPLAY_LABELS[display]}</Text>
          </Text>
          <ChevronDown size={18} color={colors.text.primary} strokeWidth={2} />
        </Pressable>
      </View>
      <View style={styles.pad}>
        {display === 'today' ? <TodayCard stats={stats} /> : <WeekCard stats={stats} />}
      </View>

      {/* Insights */}
      <View style={styles.sectionHead}>
        <Text style={styles.section}>Insights</Text>
        <Text color={colors.text.tertiary}>Last 4 weeks</Text>
      </View>
      <View style={styles.pad} testID="insights">
        <InsightsSection stats={stats} />
      </View>

      <BottomSheet open={pickerOpen} onClose={() => setPickerOpen(false)} title="Display">
        <SheetRow
          icon={CalendarDays}
          title="Today"
          subtitle="So far today, compared with yesterday"
          testID="display-today"
          onPress={() => {
            setDisplay('today');
            setPickerOpen(false);
          }}
        />
        <SheetRow
          icon={CalendarRange}
          title="Last 7 days"
          subtitle="The week so far, by day and method"
          testID="display-week"
          onPress={() => {
            setDisplay('week');
            setPickerOpen(false);
          }}
        />
      </BottomSheet>
    </>
  );
}

function PaymentCarousel({ payments, doneId }: { payments: Payment[]; doneId: string | null }) {
  const { width } = useWindowDimensions();
  const tileWidth = Math.min(width - spacing.screen * 2 - 28, 420);
  const step = tileWidth + spacing.md;
  const [page, setPage] = useState(0);
  const listRef = useRef<FlatList<Payment>>(null);

  // A just-finished payment is the newest: bring it into view for the "DONE" moment.
  useEffect(() => {
    if (doneId) listRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, [doneId]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(e.nativeEvent.contentOffset.x / step));
  };

  return (
    <View>
      <FlatList
        ref={listRef}
        testID="payments-carousel"
        horizontal
        data={payments}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => (
          <PaymentTile payment={item} width={tileWidth} done={item.id === doneId} />
        )}
        ItemSeparatorComponent={CarouselGap}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        contentContainerStyle={styles.carousel}
        onScroll={onScroll}
        scrollEventThrottle={32}
      />
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no">
        {payments.map((p, i) => (
          <View key={p.id} style={[styles.dot, i === page && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

function CarouselGap() {
  return <View style={{ width: spacing.md }} />;
}

function TodayCard({ stats }: { stats: StatsResponse }) {
  const goal = goalProgress(stats.today.collectedCents, stats.dailyGoalCents);
  return (
    <Card>
      <Text style={styles.cardTitle}>Today</Text>
      <StatRow
        dot={colors.dot.blue}
        label="Collected"
        value={formatCents(stats.today.collectedCents)}
      />
      <StatRow dot={colors.dot.green} label="Payments" value={String(stats.today.count)} />
      <StatRow
        dot={colors.dot.orange}
        label="vs. yesterday, same time"
        value={trendText(trend(stats.today.collectedCents, stats.today.previousCollectedCents))}
      />
      <StatRow
        dot={colors.dot.purple}
        label="Daily goal"
        value={`${formatPercent(goal.ratio)} of ${formatCents(stats.dailyGoalCents).replace('.00', '')}`}
        last
      />
    </Card>
  );
}

function WeekCard({ stats }: { stats: StatsResponse }) {
  const { cardCents, checkCents } = stats.methodSplit;
  const splitTotal = cardCents + checkCents;
  const share = (c: number) => (splitTotal ? `  ·  ${formatPercent(c / splitTotal)}` : '');
  return (
    <Card>
      <Text style={styles.cardTitle}>Last 7 days</Text>
      <StatRow
        dot={colors.dot.blue}
        label="Collected"
        value={formatCents(stats.last7Days.collectedCents)}
      />
      <StatRow dot={colors.dot.green} label="Payments" value={String(stats.last7Days.count)} />
      <StatRow
        dot={colors.dot.orange}
        label="vs. previous 7 days"
        value={trendText(
          trend(stats.last7Days.collectedCents, stats.last7Days.previousCollectedCents),
        )}
      />
      <StatRow
        dot={colors.dot.yellow}
        label="Card"
        value={`${formatCents(cardCents)}${share(cardCents)}`}
      />
      <StatRow
        dot={colors.dot.purple}
        label="Check"
        value={`${formatCents(checkCents)}${share(checkCents)}`}
      />
      <StatRow
        dot={colors.accent.red}
        label="Success rate"
        value={stats.successRate === null ? '—' : formatPercent(stats.successRate)}
        last
      />
      <View style={styles.chart}>
        <WeekChart days={stats.daily} goalCents={stats.dailyGoalCents} />
      </View>
    </Card>
  );
}

function trendText(t: Trend): string {
  if (t.direction === 'flat') return 'Same';
  const arrow = t.direction === 'up' ? '▲' : '▼';
  return t.pct === null ? `${arrow} Up` : `${arrow} ${t.pct}%`;
}

const HERO_OVERLAP = 40;

const styles = StyleSheet.create({
  content: { paddingBottom: 120 },
  pad: { paddingHorizontal: spacing.screen },
  flex: { flex: 1 },
  hero: {
    backgroundColor: colors.header.bg,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl + HERO_OVERLAP,
    gap: spacing.sm,
  },
  greeting: { fontFamily: fonts.regular, fontSize: 20, lineHeight: 28 },
  updated: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  goalCard: {
    marginTop: -HERO_OVERLAP,
    marginHorizontal: spacing.screen,
    backgroundColor: colors.bg.card,
    borderRadius: radius.card,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    boxShadow: '0 4px 12px rgba(59, 75, 82, 0.10)',
  },
  goalIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.square,
    backgroundColor: '#FDF6CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalTitle: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text.primary },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    marginTop: spacing.xxl,
    marginBottom: spacing.lg,
  },
  section: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 30, color: colors.text.primary },
  carousel: { paddingHorizontal: spacing.screen, paddingBottom: spacing.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bg.muted },
  dotActive: { width: 34, backgroundColor: colors.text.primary },
  display: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.bg.muted,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  cardTitle: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.text.primary,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.divider,
  },
  chart: { marginTop: spacing.lg },
});
