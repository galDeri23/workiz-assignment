import { LogOut, X } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, sizes, spacing } from '@/theme';
import { Text } from './Text';

export interface DrawerItem {
  label: string;
  icon: React.ComponentType<{ color: string; size: number; strokeWidth: number }>;
  onPress: () => void;
  /** The screen on show: highlighted like the active tab. */
  active?: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  name: string;
  subtitle: string;
  items: DrawerItem[];
  onLogout: () => void;
}

const WIDTH = 300;

/** Side menu: dark header with the user, list rows, Log out at the bottom (DESIGN_SYSTEM §5). */
export function Drawer({ open, onClose, name, subtitle, items, onLogout }: Props) {
  const insets = useSafeAreaInsets();
  const x = useRef(new Animated.Value(-WIDTH)).current;

  useEffect(() => {
    if (open) {
      x.setValue(-WIDTH);
      Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: true }).start();
    }
  }, [open, x]);

  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
      <Animated.View style={[styles.panel, { transform: [{ translateX: x }] }]}>
        <View style={[styles.head, { paddingTop: insets.top + spacing.lg }]}>
          <Pressable
            onPress={onClose}
            accessibilityLabel="Close menu"
            hitSlop={12}
            style={styles.close}
          >
            <X color={colors.brand.yellow} size={sizes.icon} strokeWidth={sizes.iconStroke} />
          </Pressable>
          <View style={styles.avatar}>
            <Text variant="title">{initials}</Text>
          </View>
          <Text variant="title" color={colors.text.onDark}>
            {name}
          </Text>
          <Text variant="caption" color={colors.text.onDark} style={{ opacity: 0.8 }}>
            {subtitle}
          </Text>
        </View>
        <View style={styles.list}>
          {items.map(({ label, icon: Icon, onPress, active }) => (
            <Row
              key={label}
              label={label}
              onPress={onPress}
              active={active}
              testID={`drawer-${label.toLowerCase().replace(/\s+/g, '-')}`}
            >
              <Icon
                color={active ? colors.accent.green : colors.text.primary}
                size={sizes.icon}
                strokeWidth={active ? 2.25 : sizes.iconStroke}
              />
            </Row>
          ))}
        </View>
        <View style={{ paddingBottom: insets.bottom + spacing.lg }}>
          <Row label="Log out" onPress={onLogout} testID="drawer-logout">
            <LogOut color={colors.accent.red} size={sizes.icon} strokeWidth={sizes.iconStroke} />
          </Row>
        </View>
      </Animated.View>
    </Modal>
  );
}

function Row({
  label,
  onPress,
  children,
  active,
  testID,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  active?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        active && styles.rowActive,
        pressed && { backgroundColor: colors.bg.page },
      ]}
    >
      {children}
      <Text variant={active ? 'bodyStrong' : 'body'}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.4)' },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: WIDTH,
    backgroundColor: colors.bg.card,
  },
  head: {
    backgroundColor: colors.header.bg,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    gap: spacing.xs,
  },
  close: { alignSelf: 'flex-end' },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  list: { flex: 1, paddingTop: spacing.sm },
  rowActive: { backgroundColor: colors.pill.success.bg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: sizes.control,
    paddingHorizontal: spacing.xl,
  },
});
