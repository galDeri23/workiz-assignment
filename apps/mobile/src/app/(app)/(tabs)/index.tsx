import type { Payment, StatsResponse } from '@workiz/shared';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect } from 'expo-router';
import { Menu, ReceiptText, WifiOff } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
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
import { goalProgress } from '@/lib/stats';
import { colors, fonts, spacing } from '@/theme';
import {
  AppHeader,
  Confetti,
  type ScreenPoint,
  EmptyState,
  headerIcon,
  LoadingState,
  PaymentTile,
  Screen,
  Text,
  InsightsReport,
  SectionHeader,
  TodayHero,
  UnpaidCard,
} from '@/ui';

const DONE_VISIBLE_MS = 2600;

/** Home, laid out like the Workiz app: greeting, overlapping card, payments carousel, dashboard. */
export default function HomeScreen() {
  const { openDrawer } = useDrawer();
  const { data, error, isPending, isRefetching, refetch } = useStats();

  // Fresh numbers whenever Home comes back into view (e.g. after a payment).
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const goalBurst = useGoalCelebration(data);
  const { doneId, burst: paymentBurst, burstFrom } = usePaymentCelebration(data);

  // Back from a successful payment: start from the top, where the new card lands.
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const celebrating = useCelebratedPayment() !== null;
  useEffect(() => {
    if (celebrating) scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [celebrating]);

  return (
    <Screen>
      <AppHeader
        title="Payments"
        left={{ icon: <Menu {...headerIcon} />, onPress: openDrawer, label: 'Open menu' }}
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
      >
        <View style={styles.hero}>
          <Text style={styles.greeting} color={colors.text.onDark}>
            Hey Tech, here is your day
          </Text>
        </View>

        {data ? (
          <Dashboard stats={data} doneId={doneId} onDone={burstFrom} />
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
      <Confetti burstKey={goalBurst} />
      {/* Bursts out of the new payment's card once it's on screen. */}
      <Confetti burstKey={paymentBurst.key} origin={paymentBurst.origin} />
    </Screen>
  );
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
  const [burst, setBurst] = useState<{ key: number; origin: ScreenPoint | null }>({
    key: 0,
    origin: null,
  });
  const burstFrom = useCallback(
    (origin: ScreenPoint) => setBurst((b) => ({ key: b.key + 1, origin })),
    [],
  );
  const arrived = !!celebrated && !!stats?.recent.some((p) => p.id === celebrated);

  useEffect(() => {
    if (!arrived || !celebrated) return;
    setDoneId(celebrated);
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

  return { doneId, burst, burstFrom };
}

/**
 * Home, top to bottom from "now" to "over time": today against the goal, the latest
 * payments, money to go back for, then the numbers grouped as money, rhythm and customers.
 */
function Dashboard({
  stats,
  doneId,
  onDone,
}: {
  stats: StatsResponse;
  doneId: string | null;
  onDone: (center: ScreenPoint) => void;
}) {
  return (
    <>
      {/* Overlaps the header, like Workiz "Needs Attention". */}
      <View style={styles.heroCard}>
        <TodayHero stats={stats} onPress={() => router.navigate('/payments')} />
      </View>

      {/* Latest payments */}
      <View style={[styles.pad, styles.firstHead]}>
        <SectionHeader
          icon={ReceiptText}
          title="Latest payments"
          subtitle="Your last five, newest first"
          right={
            stats.recent.length > 0 ? (
              <Pressable
                onPress={() => router.navigate('/payments')}
                hitSlop={8}
                accessibilityRole="link"
              >
                <Text color={colors.text.link}>See all</Text>
              </Pressable>
            ) : undefined
          }
        />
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
        <PaymentCarousel payments={stats.recent} doneId={doneId} onDone={onDone} />
      )}

      {/* Declines nobody collected since: money to go back for. */}
      {stats.unpaid.items.length > 0 ? (
        <View style={[styles.pad, styles.unpaid]}>
          <UnpaidCard
            unpaid={stats.unpaid}
            onRetry={(item) =>
              router.push({
                pathname: '/add-payment',
                params: { amount: String(item.amountCents), customer: item.customerName },
              })
            }
          />
        </View>
      ) : null}

      {/* The numbers: money, rhythm, customers. */}
      <View style={[styles.pad, styles.report]} testID="insights">
        <InsightsReport stats={stats} />
      </View>
    </>
  );
}

function PaymentCarousel({
  payments,
  doneId,
  onDone,
}: {
  payments: Payment[];
  doneId: string | null;
  onDone: (center: ScreenPoint) => void;
}) {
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
          <PaymentTile
            payment={item}
            width={tileWidth}
            done={item.id === doneId}
            onDone={item.id === doneId ? onDone : undefined}
          />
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
  heroCard: { marginTop: -HERO_OVERLAP, marginHorizontal: spacing.screen },
  firstHead: { marginTop: spacing.xl, marginBottom: spacing.md },
  report: { marginTop: spacing.xxl },
  carousel: { paddingHorizontal: spacing.screen, paddingBottom: spacing.sm },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: spacing.md },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.bg.muted },
  dotActive: { width: 34, backgroundColor: colors.text.primary },
  unpaid: { marginTop: spacing.xl },
});
