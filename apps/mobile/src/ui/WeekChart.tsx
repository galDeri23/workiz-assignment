import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatCents, formatCentsCompact } from '@/lib/format';
import { chartScale, weekdayLabel } from '@/lib/stats';
import { colors, fonts, spacing } from '@/theme';
import { Text } from './Text';

interface Props {
  days: { date: string; collectedCents: number }[];
  goalCents: number;
}

const HEIGHT = 140;

/**
 * 7-day bar chart: today's bar is yellow, the rest muted, with a dashed daily-goal line.
 * Tap a bar to see its exact amount.
 */
export function WeekChart({ days, goalCents }: Props) {
  const [selected, setSelected] = useState(days.length - 1);
  const { bars, goalAt } = chartScale(
    days.map((d) => d.collectedCents),
    goalCents,
  );
  const active = days[selected];

  return (
    <View>
      <View style={styles.readout}>
        <Text variant="caption" color={colors.text.secondary}>
          {active ? (selected === days.length - 1 ? 'Today' : weekdayLabel(active.date)) : ''}
        </Text>
        <Text variant="bodyStrong" numeric>
          {active ? formatCents(active.collectedCents) : ''}
        </Text>
      </View>

      <View style={[styles.plot, { height: HEIGHT }]}>
        <View style={[styles.goalLine, { bottom: goalAt * HEIGHT }]} pointerEvents="none" />
        {days.map((d, i) => {
          const isToday = i === days.length - 1;
          const isSelected = i === selected;
          return (
            <Pressable
              key={d.date}
              style={styles.column}
              onPress={() => setSelected(i)}
              accessibilityRole="button"
              accessibilityLabel={`${weekdayLabel(d.date)}: ${formatCents(d.collectedCents)}`}
              accessibilityState={{ selected: isSelected }}
            >
              <View
                style={[
                  styles.bar,
                  {
                    height: Math.max(4, (bars[i] ?? 0) * HEIGHT),
                    backgroundColor: isToday ? colors.brand.yellow : colors.bg.muted,
                  },
                  isSelected && !isToday && { backgroundColor: colors.accent.blue },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <View style={styles.labels}>
        {days.map((d, i) => (
          <Text
            key={d.date}
            variant="tabLabel"
            color={i === selected ? colors.text.primary : colors.text.tertiary}
            style={styles.label}
          >
            {weekdayLabel(d.date)}
          </Text>
        ))}
      </View>

      <View style={styles.legend}>
        <View style={styles.legendLine} />
        <Text style={styles.legendText}>Daily goal {formatCentsCompact(goalCents)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  readout: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  plot: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  column: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 6, borderTopRightRadius: 6, width: '100%' },
  goalLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.text.tertiary,
    zIndex: 1,
  },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  legendLine: {
    width: 20,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.text.tertiary,
  },
  legendText: { fontFamily: fonts.medium, fontSize: 12, color: colors.text.secondary },
  labels: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  label: { flex: 1, textAlign: 'center' },
});
