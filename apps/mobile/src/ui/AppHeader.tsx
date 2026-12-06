import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, sizes, spacing } from '@/theme';
import { Text } from './Text';

interface Props {
  title: string;
  subtitle?: string;
  /** Leading icon (hamburger, back, close) with its handler. */
  left?: { icon: ReactNode; onPress: () => void; label: string };
  right?: ReactNode;
  /** `light`: white bar with a centered slate title, for the payment flow (Workiz "Collect payment"). */
  variant?: 'dark' | 'light';
}

/** Dark slate bar with a yellow title (DESIGN_SYSTEM §1). Draws under the status bar. */
export function AppHeader({ title, subtitle, left, right, variant = 'dark' }: Props) {
  const insets = useSafeAreaInsets();
  if (variant === 'light') {
    return (
      <View style={[styles.lightBar, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.row}>
          <View style={styles.side}>
            {left ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={left.label}
                onPress={left.onPress}
                hitSlop={12}
              >
                {left.icon}
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.lightTitle} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          <View style={[styles.side, styles.sideRight]}>{right}</View>
        </View>
      </View>
    );
  }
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

/** Icon props for the light header. */
export const lightHeaderIcon = {
  color: colors.text.primary,
  size: 26,
  strokeWidth: 1.75,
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
  lightBar: {
    backgroundColor: colors.bg.card,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.sm,
  },
  side: { width: 48 },
  sideRight: { alignItems: 'flex-end' },
  lightTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 20,
    lineHeight: 28,
    color: colors.text.primary,
  },
});
