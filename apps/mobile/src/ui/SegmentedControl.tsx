import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, radius, spacing } from '@/theme';
import { Text } from './Text';

interface Props<T extends string> {
  options: readonly T[];
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  testID?: string;
}

/** Grey pill track; the selected option is a white pill with blue text (DESIGN_SYSTEM §5). */
export function SegmentedControl<T extends string>({
  options,
  labels,
  value,
  onChange,
  testID,
}: Props<T>) {
  return (
    <View style={styles.track} accessibilityRole="tablist" testID={testID}>
      {options.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            testID={testID ? `${testID}-${option}` : undefined}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text
              style={styles.label}
              color={selected ? colors.accent.blue : colors.text.secondary}
            >
              {labels[option]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: colors.bg.segment,
    borderRadius: radius.pill,
    padding: 3,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  selected: {
    backgroundColor: colors.bg.card,
    boxShadow: '0 1px 3px rgba(59, 75, 82, 0.15)',
  },
  label: { fontFamily: fonts.semibold, fontSize: 14 },
});
