import type { Insights, StatsResponse } from '@workiz/shared';
import {
  Clock3,
  Flame,
  Gauge,
  PartyPopper,
  Receipt,
  Trophy,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatCents } from '@/lib/format';
import {
  calendarWeeks,
  clockLabel,
  dayLabel,
  heatLevel,
  peakWindow,
  todayPace,
  visibleHours,
} from '@/lib/insights';
import { goalProgress } from '@/lib/stats';
import { colors, fonts, radius, spacing } from '@/theme';
import { Card } from './Card';
import { Text } from './Text';

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MEDALS = ['🥇', '🥈', '🥉'];

/**
 * Home "Insights": streak, today's pace, ticket sizes, a 4-week heatmap, busy hours and
 * top customers. Everything comes from `/stats`, computed in the device's time zone.
 */
export function InsightsSection({ stats }: { stats: StatsResponse }) {
  const { insights } = stats;
  return (
    <View style={styles.section}>
      <View style={styles.tiles}>
        <StreakTile insights={insights} />
        <PaceTile stats={stats} />
      </View>
      <View style={styles.tiles}>
        <Tile
          icon={Receipt}
          tint={colors.accent.blue}
          label="Average ticket"
          value={
            insights.averageTicketCents === null ? '—' : formatCents(insights.averageTicketCents)
          }
          caption="Last 7 days"
          testID="insight-average"
        />
        <Tile
          icon={Trophy}
          tint={colors.dot.purple}
          label="Top payment"
          value={insights.largestPayment ? formatCents(insights.largestPayment.amountCents) : '—'}
          caption={insights.largestPayment?.customerName ?? 'Last 7 days'}
          testID="insight-largest"
        />
      </View>
      <HeatmapCard insights={insights} todayCents={stats.today.collectedCents} />
      <BusyHoursCard hourly={insights.hourly} />
      {insights.topCustomers.length > 0 ? <TopCustomersCard insights={insights} /> : null}
    </View>
  );
}

function Tile({
  icon: Icon,
  tint,
  label,
  value,
  caption,
  testID,
}: {
  icon: LucideIcon;
  tint: string;
  label: string;
  value: string;
  caption: string;
  testID?: string;
}) {
  return (
    <Card style={styles.tile}>
      <View accessible accessibilityLabel={`${label}: ${value}. ${caption}`} testID={testID}>
        <View style={styles.tileHead}>
          <Icon size={18} color={tint} strokeWidth={2} />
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
    ? 'A payment every day 🔥'
    : n > 0
      ? `Collect today to make it ${n + 1}`
      : 'Collect today to start one';
  return (
    <Tile
      icon={Flame}
      tint={colors.dot.orange}
      label="Streak"
      value={`${n} ${n === 1 ? 'day' : 'days'}`}
      caption={caption}
      testID="insight-streak"
    />
  );
}

function PaceTile({ stats }: { stats: StatsResponse }) {
  const collected = stats.today.collectedCents;
  const goal = goalProgress(collected, stats.dailyGoalCents);
  const pace = todayPace(collected, stats.dailyGoalCents, new Date());
  if (goal.reached) {
    return (
      <Tile
        icon={PartyPopper}
        tint={colors.dot.green}
        label="Daily goal"
        value="Reached!"
        caption={`${formatCents(collected)} today`}
        testID="insight-pace"
      />
    );
  }
  if (pace?.goalAt) {
    return (
      <Tile
        icon={Gauge}
        tint={colors.dot.green}
        label="Goal at this pace"
        value={clockLabel(pace.goalAt)}
        caption={`On pace for ${formatCents(pace.projectedCents)}`}
        testID="insight-pace"
      />
    );
  }
  if (pace) {
    return (
      <Tile
        icon={Gauge}
        tint={colors.dot.green}
        label="On pace for"
        value={formatCents(pace.projectedCents)}
        caption={`${formatCents(goal.remainingCents)} short of the goal`}
        testID="insight-pace"
      />
    );
  }
  return (
    <Tile
      icon={Gauge}
      tint={colors.dot.green}
      label="Today's pace"
      value={formatCents(collected)}
      caption="Pace shows 8 AM – 6 PM, once payments come in"
      testID="insight-pace"
    />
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
        <Text style={styles.cardTitle}>Last 4 weeks</Text>
        {record ? (
          <View style={styles.badge} testID="insight-record">
            <Text style={styles.badgeText}>🏆 New record today</Text>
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
          : best
            ? `Best day: ${dayLabel(best.date)} · ${formatCents(best.collectedCents)}`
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
      <Text style={styles.cardTitle}>Top customers</Text>
      {insights.topCustomers.map((c, i) => (
        <View
          key={c.name}
          style={[styles.customer, i > 0 && styles.customerDivider]}
          accessible
          accessibilityLabel={`Number ${i + 1}: ${c.name}, ${formatCents(c.collectedCents)} from ${c.count} payments`}
        >
          <Text style={styles.medal}>{MEDALS[i]}</Text>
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
  section: { gap: spacing.md },
  flex: { flex: 1 },
  tiles: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, padding: spacing.lg },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tileValue: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 30,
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
  medal: { fontSize: 24 },
  customerName: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text.primary },
});
