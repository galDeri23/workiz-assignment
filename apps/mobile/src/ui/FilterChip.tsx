import { Pressable, StyleSheet } from 'react-native';
import { colors, fonts, radius, spacing } from '@/theme';
import { Text } from './Text';

interface Props {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Shown as "Paid (12)". */
  count?: number;
  testID?: string;
}

/** Pill chip: blue when selected, grey otherwise (DESIGN_SYSTEM §5 FilterChip). */
export function FilterChip({ label, selected, onPress, count, testID }: Props) {
  const text = count === undefined ? label : `${label} (${count})`;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.selected : styles.unselected,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.label} color={selected ? colors.text.onDark : colors.text.primary}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 36,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.accent.blue },
  unselected: { backgroundColor: colors.bg.muted },
  pressed: { opacity: 0.8 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
});
