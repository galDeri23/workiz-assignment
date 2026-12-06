import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, sizes, spacing } from '@/theme';
import { Text } from './Text';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/** White sheet with a drag handle that slides up from the bottom (DESIGN_SYSTEM §5). */
export function BottomSheet({ open, onClose, title, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.handle} />
        <Text variant="h2" style={styles.title}>
          {title}
        </Text>
        {children}
      </View>
    </Modal>
  );
}

export function SheetRow({
  icon: Icon,
  title,
  subtitle,
  onPress,
  testID,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bg.page }]}
    >
      <View style={styles.iconWrap}>
        <Icon color={colors.accent.blue} size={sizes.icon} strokeWidth={sizes.iconStroke} />
      </View>
      <View style={styles.flex}>
        <Text variant="title">{title}</Text>
        {subtitle ? (
          <Text variant="caption" color={colors.text.secondary}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <ChevronRight
        color={colors.text.tertiary}
        size={sizes.iconSmall}
        strokeWidth={sizes.iconStroke}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.bg.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingTop: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 64,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.bg.muted,
    marginBottom: spacing.lg,
  },
  title: { paddingHorizontal: spacing.screen, marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 72,
    paddingHorizontal: spacing.screen,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});
