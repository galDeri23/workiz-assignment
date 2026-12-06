import * as Haptics from 'expo-haptics';
import { Plus } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';
import { colors, shadows, sizes } from '@/theme';

/** Yellow round button with a white ring: opens Add Payment from any tab (DECISIONS P6). */
export function Fab({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID="fab-add-payment"
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.94 }] }]}
    >
      <Plus color={colors.text.primary} size={28} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    width: sizes.fab,
    height: sizes.fab,
    borderRadius: sizes.fab / 2,
    backgroundColor: colors.brand.yellow,
    borderWidth: 4,
    borderColor: colors.bg.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.fab,
  },
});
