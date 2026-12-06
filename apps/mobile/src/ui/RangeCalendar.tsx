import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { monthGrid, monthTitle, pickDay, startOfDay, WEEKDAY_INITIALS } from '@/lib/report-range';
import { colors, fonts, sizes, spacing } from '@/theme';
import { Text } from './Text';

export interface DaySelection {
  start: Date | null;
  end: Date | null;
}

const CELL = 44;

/**
 * Month calendar for picking a date range: tap the first day, then the last. Days after
 * `max` (today) can't be picked, and you can't page past its month.
 */
export function RangeCalendar({
  value,
  onChange,
  max,
}: {
  value: DaySelection;
  onChange: (next: DaySelection) => void;
  max: Date;
}) {
  const anchor = value.end ?? value.start ?? max;
  const [month, setMonth] = useState({ y: anchor.getFullYear(), m: anchor.getMonth() });
  const last = startOfDay(max).getTime();
  const atMax = month.y === max.getFullYear() && month.m === max.getMonth();
  const step = (n: number) =>
    setMonth(({ y, m }) => {
      const d = new Date(y, m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  const start = value.start?.getTime();
  const end = value.end?.getTime();

  return (
    <View>
      <View style={styles.head}>
        <Pressable
          onPress={() => step(-1)}
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          hitSlop={8}
          style={styles.arrow}
          testID="cal-prev"
        >
          <ChevronLeft size={sizes.icon} color={colors.text.primary} strokeWidth={2} />
        </Pressable>
        <Text variant="title" accessibilityLiveRegion="polite">
          {monthTitle(month.y, month.m)}
        </Text>
        <Pressable
          onPress={() => step(1)}
          disabled={atMax}
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: atMax }}
          hitSlop={8}
          style={styles.arrow}
          testID="cal-next"
        >
          <ChevronRight
            size={sizes.icon}
            color={atMax ? colors.text.overline : colors.text.primary}
            strokeWidth={2}
          />
        </Pressable>
      </View>

      <View style={styles.row}>
        {WEEKDAY_INITIALS.map((w, i) => (
          <Text key={i} variant="caption" color={colors.text.tertiary} style={styles.weekday}>
            {w}
          </Text>
        ))}
      </View>

      {monthGrid(month.y, month.m).map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((day, c) => {
            if (!day) return <View key={c} style={styles.cell} />;
            const t = day.getTime();
            const future = t > last;
            const isEdge = t === start || t === end;
            const inside = start !== undefined && end !== undefined && t > start && t < end;
            // The tinted band joins the start and end circles.
            const bandLeft = end !== undefined && t !== start && (inside || t === end);
            const bandRight = end !== undefined && t !== end && (inside || t === start);
            return (
              <Pressable
                key={c}
                testID={`cal-day-${day.getDate()}`}
                disabled={future}
                onPress={() => onChange(pickDay(value, day))}
                accessibilityRole="button"
                accessibilityLabel={day.toDateString()}
                accessibilityState={{ selected: isEdge || inside, disabled: future }}
                style={styles.cell}
              >
                {bandLeft ? <View style={[styles.band, styles.bandLeft]} /> : null}
                {bandRight ? <View style={[styles.band, styles.bandRight]} /> : null}
                <View style={[styles.day, isEdge && styles.edge]}>
                  <Text
                    style={styles.dayText}
                    color={
                      isEdge
                        ? colors.text.onDark
                        : future
                          ? colors.text.overline
                          : colors.text.primary
                    }
                  >
                    {day.getDate()}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  arrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: spacing.xs },
  cell: { flex: 1, height: CELL, alignItems: 'center', justifyContent: 'center' },
  band: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    width: '50%',
    backgroundColor: colors.accent.blueTint,
  },
  bandLeft: { left: 0 },
  bandRight: { right: 0 },
  day: {
    width: CELL - 8,
    height: CELL - 8,
    borderRadius: (CELL - 8) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  edge: { backgroundColor: colors.accent.blue },
  dayText: { fontFamily: fonts.medium, fontSize: 15 },
});
