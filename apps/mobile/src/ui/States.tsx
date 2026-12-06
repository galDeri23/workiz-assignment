import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { colors, sizes, spacing } from '@/theme';
import { Button } from './Button';
import { Text } from './Text';

interface Props {
  icon: LucideIcon;
  title: string;
  message?: string;
  action?: { title: string; onPress: () => void };
}

/** Large tinted circle with a line icon and a bold caption (DESIGN_SYSTEM §5 EmptyState). */
export function EmptyState({ icon: Icon, title, message, action }: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.circle}>
        <Icon color={colors.text.primary} size={40} strokeWidth={sizes.iconStroke} />
        <View style={styles.accent} />
      </View>
      <Text variant="title" style={styles.center}>
        {title}
      </Text>
      {message ? (
        <Text color={colors.text.secondary} style={styles.center}>
          {message}
        </Text>
      ) : null}
      {action ? (
        <Button
          variant="outline"
          title={action.title}
          onPress={action.onPress}
          style={styles.button}
        />
      ) : null}
    </View>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.text.primary} size="large" />
      <Text variant="title">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxxl },
  circle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.bg.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  accent: {
    position: 'absolute',
    top: 22,
    right: 22,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.brand.yellow,
  },
  center: { textAlign: 'center', maxWidth: 300 },
  button: { alignSelf: 'stretch', marginTop: spacing.sm },
});
