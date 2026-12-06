import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

/** Root of every screen: paints the page background so it never depends on the navigator. */
export function Screen({ children, white }: { children: ReactNode; white?: boolean }) {
  return <View style={[styles.screen, white && styles.white]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.page },
  /** The payment flow is white, as in the Workiz "Collect payment" screens. */
  white: { backgroundColor: colors.bg.card },
});
