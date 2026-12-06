import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';
import { Text } from './Text';

export type PillTone = keyof typeof colors.pill;

/** Tinted pill with bold text: amounts (neutral) and statuses (DESIGN_SYSTEM §2). */
export function Pill({ tone = 'neutral', children }: { tone?: PillTone; children: ReactNode }) {
  const { bg, fg } = colors.pill[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text variant="caption" color={fg} numeric style={styles.text}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: radius.square,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  text: { fontFamily: 'Poppins_600SemiBold' },
});
