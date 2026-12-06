import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radius, shadows, spacing } from '@/theme';

interface Props {
  children: ReactNode;
  /** 4px blue bar on the left, as on Workiz schedule cards. */
  accent?: boolean;
  padded?: boolean;
  style?: ViewStyle;
}

export function Card({ children, accent, padded = true, style }: Props) {
  return (
    <View style={[styles.card, padded && styles.padded, style]}>
      {accent ? <View style={styles.accent} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bg.card,
    borderRadius: radius.card,
    overflow: 'hidden',
    ...shadows.card,
  },
  padded: { padding: spacing.xl },
  accent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: colors.accent.blue,
  },
});
