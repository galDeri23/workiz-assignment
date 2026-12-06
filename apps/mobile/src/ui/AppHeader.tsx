import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, sizes, spacing } from '@/theme';
import { Text } from './Text';

interface Props {
  title: string;
  subtitle?: string;
  /** Leading icon (hamburger, back, close) with its handler. */
  left?: { icon: ReactNode; onPress: () => void; label: string };
  right?: ReactNode;
}

/** Dark slate bar with a yellow title (DESIGN_SYSTEM §1). Draws under the status bar. */
export function AppHeader({ title, subtitle, left, right }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.row}>
        {left ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={left.label}
            onPress={left.onPress}
            hitSlop={12}
            style={styles.leftButton}
          >
            {left.icon}
          </Pressable>
        ) : null}
        <Text
          variant="headerTitle"
          color={colors.brand.yellow}
          style={styles.title}
          numberOfLines={1}
        >
          {title}
        </Text>
        {right}
      </View>
      {subtitle ? (
        <Text color={colors.text.onDark} style={styles.subtitle}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export const headerIcon = {
  color: colors.brand.yellow,
  size: sizes.icon,
  strokeWidth: sizes.iconStroke,
};

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.header.bg,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.lg,
  },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: spacing.lg },
  leftButton: { marginLeft: -spacing.xs },
  title: { flex: 1 },
  subtitle: { marginTop: spacing.xs },
});
