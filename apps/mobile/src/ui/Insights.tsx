import { CARD_FEE, type Insights, type StatsResponse } from '@workiz/shared';
import {
  BadgeCheck,
  CalendarDays,
  Clock3,
  CreditCard,
  Flame,
  PiggyBank,
  Receipt,
  Star,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatCents, formatPercent } from '@/lib/format';
import { calendarWeeks, dayLabel, heatLevel, peakWindow, visibleHours } from '@/lib/insights';
import { colors, fonts, radius, spacing } from '@/theme';
import { Card } from './Card';
import { WeekSummary } from './WeekSummary';
import { Text } from './Text';

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * Home's numbers, grouped by the question they answer: money (what came in and what you
 * keep), rhythm (when the money comes in) and customers (who pays). Everything comes from
 * `/stats`, computed in the device's time zone.
 */
export function InsightsReport({ stats }: { stats: StatsResponse }) {
  const { insights, methodSplit } = stats;
  const splitTotal = methodSplit.cardCents + methodSplit.checkCents;
  const cardShare = splitTotal ? methodSplit.cardCents / splitTotal : null;
  return (
    <View style={styles.report}>
      <Section
        icon={Wallet}

        title="Money"
        subtitle="Last 7 days: what came in, and what you keep"
      >
        <WeekSummary stats={stats} />
        <TakeHomeCard stats={stats} />
        <View style={styles.tiles}>
          <Tile
            icon={Receipt}
            label="Average ticket"
            value={
              insights.averageTicketCents === null ? '—' : formatCents(insights.averageTicketCents)
            }
            caption="Per paid job"
            testID="insight-average"
          />
          <Tile
            icon={Trophy}
            label="Top payment"
            value={insights.largestPayment ? formatCents(insights.largestPayment.amountCents) : '—'}
            caption={insights.largestPayment?.customerName ?? 'None yet'}
            testID="insight-largest"
          />
        </View>
        <View style={styles.tiles}>
          <Tile
            icon={CreditCard}
            label="Paid by card"
            value={cardShare === null ? '—' : formatPercent(cardShare)}
            caption={
              cardShare === null
                ? 'No payments yet'
                : `${formatCents(methodSplit.checkCents)} by check`
            }
            testID="insight-split"
          />
          <Tile
            icon={BadgeCheck}
            label="Success rate"
            value={stats.successRate === null ? '—' : formatPercent(stats.successRate)}
            caption="Of all attempts"
            testID="insight-success"
          />
        </View>
      </Section>

      <Section
        icon={CalendarDays}

        title="Your rhythm"
        subtitle="Last 4 weeks: which days and hours bring the money in"
      >
        <View style={styles.tiles}>
          <StreakTile insights={insights} />
          <Tile
            icon={Star}
            label="Best day"
            value={insights.bestDay ? formatCents(insights.bestDay.collectedCents) : '—'}
            caption={insights.bestDay ? dayLabel(insights.bestDay.date) : 'Last 4 weeks'}
            testID="insight-best-day"
          />
        </View>
        <HeatmapCard insights={insights} todayCents={stats.today.collectedCents} />
        <BusyHoursCard hourly={insights.hourly} />
      </Section>

      {insights.topCustomers.length > 0 ? (
        <Section
          icon={Users}

          title="Customers"
          subtitle="Who paid you the most in the last 4 weeks"
        >
          <TopCustomersCard insights={insights} />
        </Section>
      ) : null}
    </View>
  );
}

/** A titled group of Home cards: icon, title and the question it answers. */
function Section({ children, ...head }: SectionHeaderProps & { children: ReactNode }) {
  return (
    <View style={styles.group}>
      <SectionHeader {...head} />
      {children}
    </View>
  );
}

interface SectionHeaderProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  right?: ReactNode;
}

export function SectionHeader({ icon: Icon, title, subtitle, right }: SectionHeaderProps) {
  return (
    <View style={styles.groupHead} accessibilityRole="header">
      <View style={styles.flex}>
        <View style={styles.groupTitleRow}>
          <Icon size={18} color={colors.text.secondary} strokeWidth={2} />
          <Text style={styles.groupTitle}>{title}</Text>
        </View>
        <Text variant="caption" color={colors.text.secondary}>
          {subtitle}
        </Text>
      </View>
      {right}
    </View>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  caption,
  testID,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  caption: string;
  testID?: string;
}) {
  return (
    <Card style={styles.tile}>
      <View accessible accessibilityLabel={`${label}: ${value}. ${caption}`} testID={testID}>
        <View style={styles.tileHead}>
          <Icon size={16} color={colors.text.tertiary} strokeWidth={2} />
          <Text
            variant="caption"
            color={colors.text.secondary}
            numberOfLines={1}
            style={styles.flex}
          >
            {label}
          </Text>
        </View>
        <Text style={styles.tileValue} numeric numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        <Text variant="caption" color={colors.text.tertiary} numberOfLines={2}>
          {caption}
        </Text>
      </View>
    </Card>
  );
}

function StreakTile({ insights }: { insights: Insights }) {
  const n = insights.streakDays;
  const caption = insights.streakIncludesToday
    ? 'A payment every day'
    : n > 0
      ? `Collect today to make it ${n + 1}`
      : 'Collect today to start one';
  return (
    <Tile
      icon={Flame}
      label="Streak"
      value={`${n} ${n === 1 ? 'day' : 'days'}`}
      caption={caption}
      testID="insight-streak"
    />
  );
}

/** Last 7 days after estimated card fees, and what taking checks saved. */
function TakeHomeCard({ stats }: { stats: StatsResponse }) {
  const { cardFeesCents, checkSavedCents, netCents } = stats.fees;
  const gross = stats.last7Days.collectedCents;
  if (gross === 0) return null;
  const netShare = netCents / gross;
  return (
    <Card>
      <View
        accessible
        accessibilityLabel={`Take-home, last 7 days: ${formatCents(netCents)}. Card fees about ${formatCents(cardFeesCents)}. Checks saved about ${formatCents(checkSavedCents)}.`}
        testID="insight-take-home"
      >
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>Take-home</Text>
        </View>
        <Text style={styles.bigValue} numeric>
          {formatCents(netCents)}
        </Text>
        <View style={styles.feeBar}>
          <View style={[styles.feeNet, { flex: netShare }]} />
          <View style={[styles.feeCut, { flex: Math.max(1 - netShare, 0.01) }]} />
        </View>
        <View style={styles.feeRow}>
          <View style={[styles.swatch, { backgroundColor: colors.accent.red }]} />
          <Text color={colors.text.secondary} style={styles.flex}>
            Card fees (est.)
          </Text>
          <Text variant="bodyStrong" numeric color={colors.accent.red}>
            −{formatCents(cardFeesCents)}
          </Text>
        </View>
        {checkSavedCents > 0 ? (
          <View style={styles.savedNote}>
            <PiggyBank size={18} color={colors.pill.success.fg} strokeWidth={2} />
            <Text variant="caption" color={colors.pill.success.fg} style={styles.flex}>
              Checks saved you about {formatCents(checkSavedCents)} in fees
            </Text>
          </View>
        ) : null}
        <Text variant="caption" color={colors.text.tertiary} style={styles.feeNote}>
          Estimated at {(CARD_FEE.rate * 100).toFixed(1)}% + {CARD_FEE.fixedCents}¢ per card
          payment.
        </Text>
      </View>
    </Card>
  );
}

function HeatmapCard({ insights, todayCents }: { insights: Insights; todayCents: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const days = insights.heatmap;
  const today = days.at(-1)?.date;
  const max = Math.max(0, ...days.map((d) => d.collectedCents));
  const best = insights.bestDay;
  const record = best !== null && todayCents > best.collectedCents;
  const picked = days.find((d) => d.date === selected);

  return (
    <Card>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>Payment days</Text>
        {record ? (
          <View style={styles.badge} testID="insight-record">
            <Text style={styles.badgeText}>New record today</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.weekRow}>
        {WEEKDAY_INITIALS.map((w, i) => (
          <Text key={i} variant="caption" color={colors.text.tertiary} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>
      {calendarWeeks(days).map((week, r) => (
        <View key={r} style={styles.weekRow}>
          {week.map((d, c) =>
            d ? (
              <Pressable
                key={d.date}
                onPress={() => setSelected(d.date === selected ? null : d.date)}
                accessibilityRole="button"
                accessibilityLabel={`${dayLabel(d.date)}: ${formatCents(d.collectedCents)}, ${d.count} payments`}
                testID={`heat-${d.date}`}
                style={[
                  styles.cell,
                  { backgroundColor: colors.heat[heatLevel(d.collectedCents, max)] },
                  d.date === today && styles.cellToday,
                  d.date === selected && styles.cellSelected,
                ]}
              />
            ) : (
              <View key={`pad-${c}`} style={[styles.cell, styles.cellEmpty]} />
            ),
          )}
        </View>
      ))}

      <View style={styles.legend}>
        <Text variant="caption" color={colors.text.tertiary}>
          Less
        </Text>
        {colors.heat.map((c) => (
          <View key={c} style={[styles.swatch, { backgroundColor: c }]} />
        ))}
        <Text variant="caption" color={colors.text.tertiary}>
          More
        </Text>
      </View>

      <Text color={colors.text.secondary} style={styles.heatNote} testID="heat-note">
        {picked
          ? `${dayLabel(picked.date)} · ${formatCents(picked.collectedCents)} · ${picked.count} ${picked.count === 1 ? 'payment' : 'payments'}`
          : 'Tap a day to see its total'}
      </Text>
    </Card>
  );
}

const BAR_HEIGHT = 72;

function BusyHoursCard({ hourly }: { hourly: number[] }) {
  const peak = peakWindow(hourly);
  const shown = visibleHours(hourly);
  const max = Math.max(1, ...shown.map((h) => hourly[h] ?? 0));
  const inPeak = (h: number) => peak !== null && h >= peak.start && h < peak.end;
  return (
    <Card>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>Busy hours</Text>
        <Clock3 size={18} color={colors.text.tertiary} strokeWidth={2} />
      </View>
      <Text color={colors.text.secondary} testID="insight-peak">
        {peak
          ? `Busiest: ${peak.label} · ${peak.count} ${peak.count === 1 ? 'payment' : 'payments'}`
          : 'No payments yet'}
      </Text>
      <View
        style={styles.bars}
        accessible
        accessibilityLabel={
          peak ? `Most payments come in between ${peak.label}` : 'No payments yet'
        }
      >
        {shown.map((h) => (
          <View key={h} style={styles.barSlot}>
            <View
              style={[
                styles.bar,
                {
                  height: Math.max(3, ((hourly[h] ?? 0) / max) * BAR_HEIGHT),
                  backgroundColor: inPeak(h) ? colors.brand.yellow : colors.bg.muted,
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.hourLabels}>
        {shown.map((h) => (
          <Text key={h} style={styles.hourLabel} color={colors.text.tertiary}>
            {h % 4 === 0 ? `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}` : ''}
          </Text>
        ))}
      </View>
    </Card>
  );
}

function TopCustomersCard({ insights }: { insights: Insights }) {
  return (
    <Card>
      {insights.topCustomers.map((c, i) => (
        <View
          key={c.name}
          style={[styles.customer, i > 0 && styles.customerDivider]}
          accessible
          accessibilityLabel={`Number ${i + 1}: ${c.name}, ${formatCents(c.collectedCents)} from ${c.count} payments`}
        >
          <View style={styles.rank}>
            <Text style={styles.rankText} numeric>
              {i + 1}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.customerName} numberOfLines={1}>
              {c.name}
            </Text>
            <Text variant="caption" color={colors.text.tertiary}>
              {c.count} {c.count === 1 ? 'payment' : 'payments'}
            </Text>
          </View>
          <Text variant="bodyStrong" numeric>
            {formatCents(c.collectedCents)}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  report: { gap: spacing.xxl },
  group: { gap: spacing.md },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  groupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  groupTitle: {
    fontFamily: fonts.semibold,
    fontSize: 18,
    lineHeight: 26,
    color: colors.text.primary,
  },
  flex: { flex: 1 },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, padding: spacing.lg },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tileValue: {
    fontFamily: fonts.semibold,
    fontSize: 20,
    lineHeight: 28,
    color: colors.text.primary,
    marginTop: spacing.sm,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 18, color: colors.text.primary },
  badge: {
    backgroundColor: colors.pill.success.bg,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.pill.success.fg },
  weekRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, aspectRatio: 1, borderRadius: 6 },
  cellEmpty: { backgroundColor: 'transparent' },
  cellToday: { borderWidth: 2, borderColor: colors.text.primary },
  cellSelected: { borderWidth: 2, borderColor: colors.accent.blue },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    marginTop: spacing.xs,
  },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  heatNote: { marginTop: spacing.md },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: BAR_HEIGHT,
    gap: 3,
    marginTop: spacing.lg,
  },
  barSlot: { flex: 1, justifyContent: 'flex-end' },
  bar: { borderRadius: 3 },
  hourLabels: { flexDirection: 'row', gap: 3, marginTop: spacing.xs },
  hourLabel: { flex: 1, fontSize: 10, textAlign: 'center', fontFamily: fonts.regular },
  customer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  customerDivider: { borderTopWidth: 1, borderTopColor: colors.border.divider },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.bg.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text.primary },
  bigValue: {
    fontFamily: fonts.semibold,
    fontSize: 26,
    lineHeight: 34,
    color: colors.text.primary,
  },
  feeBar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
    gap: 2,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  feeNet: { backgroundColor: colors.dot.green },
  feeCut: { backgroundColor: colors.accent.red },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  savedNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    backgroundColor: colors.pill.success.bg,
    borderRadius: radius.square,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  feeNote: { marginTop: spacing.sm },
  customerName: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text.primary },
});
