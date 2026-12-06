import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { Text } from './Text';

interface Props {
  dot: string;
  label: string;
  value: string;
  last?: boolean;
}

/** Colored dot + label + right-aligned bold value, as in the Workiz dashboard (DESIGN_SYSTEM §5). */
export function StatRow({ dot, label, value, last }: Props) {
  return (
    <View
      style={[styles.row, !last && styles.divider]}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Text style={styles.label}>{label}</Text>
      <Text variant="bodyStrong" numeric>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border.divider,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { flex: 1 },
});
