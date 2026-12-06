import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme';
import { Text } from './Text';

interface Props {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'outline';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
  testID?: string;
}

/** Yellow pill (primary) or slate-outlined pill (DESIGN_SYSTEM §5). */
export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
  testID,
}: Props) {
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' ? styles.primary : styles.outline,
        pressed && variant === 'primary' && { backgroundColor: colors.brand.yellowPressed },
        pressed && variant === 'outline' && { backgroundColor: colors.bg.page },
        disabled && !loading && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.text.primary} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text variant="button">{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: sizes.control,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  primary: { backgroundColor: colors.brand.yellow },
  outline: { backgroundColor: colors.bg.card, borderWidth: 1.5, borderColor: colors.text.primary },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
