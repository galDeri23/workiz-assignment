import type { PaymentMethod, PaymentStatus } from '@workiz/shared';
import { useFocusEffect } from 'expo-router';
import { ChevronLeft, ChevronRight, Menu, ReceiptText, WifiOff } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
} from 'react-native';
import { usePaymentsReport, useStatusCounts } from '@/lib/api/queries';
import { useDrawer } from '@/lib/drawer';
import { formatCents } from '@/lib/format';
import { groupByDay, PERIOD_LABELS, PERIODS, reportRange, type Period } from '@/lib/report-range';
import { colors, sizes, spacing } from '@/theme';
import {
  AppHeader,
  Button,
  Card,
  EmptyState,
  FilterChip,
  headerIcon,
  LoadingState,
  PaymentCard,
  Screen,
  SegmentedControl,
  Text,
} from '@/ui';

type MethodFilter = 'all' | PaymentMethod;
type StatusFilter = 'all' | PaymentStatus;

const METHOD_CHIPS: { value: MethodFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'card', label: 'Card' },
  { value: 'check', label: 'Check' },
];

/** Reports: pick a period, filter by method and status, scroll through the payments. */
export default function ReportsScreen() {
  const { openDrawer } = useDrawer();
  const [period, setPeriod] = useState<Period>('week');
  const [offset, setOffset] = useState(0);
  const [method, setMethod] = useState<MethodFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');

  // Same day → same ISO strings, so the query key stays stable between renders.
  const range = reportRange(period, offset);
  const base = {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    method: method === 'all' ? undefined : method,
  };
  const report = usePaymentsReport({ ...base, status: status === 'all' ? undefined : status });
  const counts = useStatusCounts(base);
  const { refetch: refetchReport } = report;
  const { refetch: refetchCounts } = counts;

  // Fresh data whenever the tab comes back into view (e.g. after a payment).
  useFocusEffect(
    useCallback(() => {
      void refetchReport();
      void refetchCounts();
    }, [refetchReport, refetchCounts]),
  );

  const items = useMemo(() => report.data?.pages.flatMap((p) => p.items) ?? [], [report.data]);
  const sections = useMemo(() => groupByDay(items), [items]);
  const summary = report.data?.pages[0]?.summary;
  const filtered = method !== 'all' || status !== 'all';

  const loadMore = () => {
    if (report.hasNextPage && !report.isFetchingNextPage && !report.isFetchNextPageError) {
      void report.fetchNextPage();
    }
  };
  const refresh = () => {
    void refetchReport();
    void refetchCounts();
  };
  const clearFilters = () => {
    setMethod('all');
    setStatus('all');
  };

  const header = (
    <View style={styles.header}>
      <SegmentedControl
        testID="period"
        options={PERIODS}
        labels={PERIOD_LABELS}
        value={period}
        onChange={(p) => {
          setPeriod(p);
          setOffset(0);
        }}
      />
      <View style={styles.rangeNav}>
        <ArrowButton
          label={`Previous ${period}`}
          testID="range-prev"
          onPress={() => setOffset((o) => o - 1)}
        >
          <ChevronLeft size={sizes.icon} color={colors.text.primary} strokeWidth={2} />
        </ArrowButton>
        <Text variant="title" testID="range-label" accessibilityLiveRegion="polite">
          {range.label}
        </Text>
        <ArrowButton
          label={`Next ${period}`}
          testID="range-next"
          disabled={offset === 0}
          onPress={() => setOffset((o) => Math.min(0, o + 1))}
        >
          <ChevronRight
            size={sizes.icon}
            color={offset === 0 ? colors.text.overline : colors.text.primary}
            strokeWidth={2}
          />
        </ArrowButton>
      </View>

      <View style={styles.chips}>
        {METHOD_CHIPS.map((c) => (
          <FilterChip
            key={c.value}
            testID={`method-${c.value}`}
            label={c.label}
            selected={method === c.value}
            onPress={() => setMethod(c.value)}
          />
        ))}
      </View>
      <View style={styles.chips}>
        <FilterChip
          testID="status-all"
          label="All"
          count={counts.data?.count}
          selected={status === 'all'}
          onPress={() => setStatus('all')}
        />
        <FilterChip
          testID="status-succeeded"
          label="Paid"
          count={counts.data?.succeededCount}
          selected={status === 'succeeded'}
          onPress={() => setStatus('succeeded')}
        />
        <FilterChip
          testID="status-failed"
          label="Declined"
          count={counts.data?.failedCount}
          selected={status === 'failed'}
          onPress={() => setStatus('failed')}
        />
      </View>

      {summary && summary.count > 0 ? (
        <Card style={styles.totals}>
          <Total label="Collected" value={formatCents(summary.collectedCents)} testID="total" />
          <View style={styles.totalsDivider} />
          <Total label="Payments" value={String(summary.count)} />
          <View style={styles.totalsDivider} />
          <Total
            label="Declined"
            value={String(summary.failedCount)}
            color={summary.failedCount ? colors.pill.danger.fg : undefined}
          />
        </Card>
      ) : null}
    </View>
  );

  const empty = report.isPending ? (
    <LoadingState label="Loading payments…" />
  ) : report.isError && !report.data ? (
    <EmptyState
      icon={WifiOff}
      title="Couldn't load payments"
      message={report.error.message}
      action={{ title: 'Try again', onPress: refresh }}
    />
  ) : (
    <EmptyState
      icon={ReceiptText}
      title="No payments here"
      message={
        filtered
          ? 'Nothing matches these filters in this period.'
          : 'No payments were collected in this period.'
      }
      action={filtered ? { title: 'Clear filters', onPress: clearFilters } : undefined}
    />
  );

  const footer = report.isFetchingNextPage ? (
    <ActivityIndicator color={colors.text.primary} style={styles.footer} />
  ) : report.isFetchNextPageError ? (
    <View style={styles.footer}>
      <Text color={colors.text.secondary} style={styles.center}>
        Couldn't load more payments.
      </Text>
      <Button title="Try again" variant="outline" onPress={() => void report.fetchNextPage()} />
    </View>
  ) : items.length > 0 && !report.hasNextPage ? (
    <Text variant="caption" color={colors.text.tertiary} style={[styles.center, styles.footer]}>
      {summary && summary.count === 1 ? 'That’s the only payment' : 'That’s all of them'}
    </Text>
  ) : undefined;

  return (
    <Screen>
      <AppHeader
        title="Reports"
        left={{ icon: <Menu {...headerIcon} />, onPress: openDrawer, label: 'Open menu' }}
      />
      <SectionList
        testID="report-list"
        sections={sections}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PaymentCard payment={item} />}
        // In Day view every payment is on the same day: the range label says it already.
        renderSectionHeader={({ section }) =>
          period === 'day' ? null : (
            <Text variant="overline" color={colors.text.overline} style={styles.sectionTitle}>
              {section.title}
            </Text>
          )
        }
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={Gap}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        contentContainerStyle={styles.content}
        style={report.isPlaceholderData ? styles.stale : null}
        refreshControl={
          <RefreshControl
            refreshing={
              report.isRefetching && !report.isFetchingNextPage && !report.isPlaceholderData
            }
            onRefresh={refresh}
          />
        }
      />
    </Screen>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

function ArrowButton({
  label,
  onPress,
  disabled,
  testID,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.arrow, pressed && styles.arrowPressed]}
    >
      {children}
    </Pressable>
  );
}

function Total({
  label,
  value,
  color,
  testID,
}: {
  label: string;
  value: string;
  color?: string;
  testID?: string;
}) {
  return (
    <View style={styles.total}>
      <Text variant="caption" color={colors.text.secondary}>
        {label}
      </Text>
      <Text variant="title" numeric color={color} testID={testID} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.screen, paddingBottom: 120, flexGrow: 1 },
  header: { gap: spacing.lg, marginBottom: spacing.sm },
  rangeNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg.card,
  },
  arrowPressed: { backgroundColor: colors.bg.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  totals: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.lg },
  total: { flex: 1, alignItems: 'center', gap: 2 },
  totalsDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.border.divider },
  sectionTitle: { marginTop: spacing.lg, marginBottom: spacing.sm },
  gap: { height: spacing.md },
  footer: { paddingVertical: spacing.xl, gap: spacing.md },
  center: { textAlign: 'center' },
  stale: { opacity: 0.6 },
});
