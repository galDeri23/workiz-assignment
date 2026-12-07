import type { Customer } from '@workiz/shared';
import { UserRoundCheck, UserRoundPlus } from 'lucide-react-native';
import type { Ref } from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { findCustomer, initials, matchCustomers } from '@/lib/customers';
import { formatCents } from '@/lib/format';
import { colors, fonts, radius, spacing } from '@/theme';
import { Text } from './Text';
import { TextField } from './TextField';

const RECENT = 8;

/** "9 payments · last $120.00 · Visa •••• 4242" */
function customerDetail(c: Customer): string {
  if (!c.lastPaid) return 'No paid payments yet';
  const count = `${c.payments} ${c.payments === 1 ? 'payment' : 'payments'}`;
  return `${count} · last ${formatCents(c.lastPaid.amountCents)} · ${c.lastPaid.label}`;
}

/**
 * The customer field of Collect payment (DESIGN_SYSTEM §5 CustomerPicker): type a
 * new name, or pick someone who has paid before: recent customers as chips while
 * it's empty, matches as you type, and a line saying whether this is a returning
 * or a new customer.
 */
export function CustomerPicker({
  value,
  onChange,
  customers,
  error,
  inputRef,
}: {
  value: string;
  onChange: (name: string) => void;
  customers: readonly Customer[];
  error?: string;
  inputRef?: Ref<TextInputInstance>;
}) {
  const typed = value.trim();
  const returning = findCustomer(customers, value);
  const matches = typed ? matchCustomers(customers, value) : [];
  const recent = typed ? [] : customers.slice(0, RECENT);

  const pick = (c: Customer) => {
    onChange(c.name);
    Keyboard.dismiss();
  };

  return (
    <View style={styles.wrap}>
      <TextField
        ref={inputRef}
        testID="customer-input"
        label="Customer"
        placeholder="Search or add a customer"
        value={value}
        onChangeText={onChange}
        autoCapitalize="words"
        autoComplete="off"
        autoCorrect={false}
        returnKeyType="done"
        error={error}
      />

      {recent.length > 0 ? (
        <View style={styles.section}>
          <Text variant="overline" color={colors.text.overline}>
            Recent customers
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.chips}
            style={styles.chipsBleed}
          >
            {recent.map((c) => (
              <Pressable
                key={c.name}
                onPress={() => pick(c)}
                accessibilityRole="button"
                accessibilityLabel={`${c.name}, ${customerDetail(c)}`}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
                testID={`customer-chip-${c.name}`}
              >
                <Avatar name={c.name} size={28} />
                <Text style={styles.chipLabel} numberOfLines={1}>
                  {c.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {matches.length > 0 ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.list}>
          {matches.map((c, i) => (
            <Pressable
              key={c.name}
              onPress={() => pick(c)}
              accessibilityRole="button"
              accessibilityLabel={`Choose ${c.name}, ${customerDetail(c)}`}
              style={({ pressed }) => [
                styles.row,
                i > 0 && styles.rowDivider,
                pressed && styles.rowPressed,
              ]}
              testID={`customer-match-${c.name}`}
            >
              <Avatar name={c.name} size={36} />
              <View style={styles.flex}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {c.name}
                </Text>
                <Text variant="caption" color={colors.text.secondary} numberOfLines={1}>
                  {customerDetail(c)}
                </Text>
              </View>
            </Pressable>
          ))}
        </Animated.View>
      ) : null}

      {typed && !error && (returning || matches.length === 0) ? (
        <Animated.View
          key={returning ? 'returning' : 'new'}
          entering={FadeIn.duration(180)}
          style={styles.status}
          accessibilityLiveRegion="polite"
          testID={returning ? 'customer-returning' : 'customer-new'}
        >
          {returning ? (
            <>
              <UserRoundCheck size={16} color={colors.pill.success.fg} strokeWidth={2} />
              <Text variant="caption" color={colors.pill.success.fg} style={styles.statusText}>
                Returning customer · {customerDetail(returning)}
              </Text>
            </>
          ) : (
            <>
              <UserRoundPlus size={16} color={colors.accent.blue} strokeWidth={2} />
              <Text variant="caption" color={colors.text.secondary} style={styles.statusText}>
                New customer
              </Text>
            </>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** Initials on a soft yellow circle. */
export function Avatar({ name, size }: { name: string; size: number }) {
  return (
    <View
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Text style={[styles.avatarText, { fontSize: size * 0.38, lineHeight: size * 0.5 }]}>
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  flex: { flex: 1 },
  section: { gap: spacing.sm, marginTop: spacing.xs },
  chipsBleed: { marginHorizontal: -spacing.screen },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.screen },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 40,
    paddingLeft: 6,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.bg.page,
    maxWidth: 220,
  },
  chipLabel: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  pressed: { opacity: 0.6 },
  list: {
    borderWidth: 1,
    borderColor: colors.border.divider,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    backgroundColor: colors.bg.card,
  },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.divider },
  rowPressed: { backgroundColor: colors.bg.page },
  rowName: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  status: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statusText: { flexShrink: 1 },
  avatar: {
    backgroundColor: colors.brand.yellowTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fonts.semibold, color: colors.text.primary },
});
