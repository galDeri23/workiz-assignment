import { useState, type ReactNode, type Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { colors, fonts, radius, sizes, spacing } from '@/theme';
import { Text } from './Text';

interface Props extends TextInputProps {
  label: string;
  /** Keeps the label for screen readers only; the placeholder carries it on screen. */
  hideLabel?: boolean;
  error?: string;
  trailing?: ReactNode;
  /** Adds a show/hide toggle. */
  password?: boolean;
  ref?: Ref<TextInputInstance>;
}

/** Outlined 56-high field with the label above and the error below (DESIGN_SYSTEM §5). */
export function TextField({
  label,
  hideLabel,
  error,
  trailing,
  password,
  style,
  onFocus,
  onBlur,
  ref,
  ...rest
}: Props) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const borderColor = error
    ? colors.accent.red
    : focused
      ? colors.accent.blue
      : colors.border.input;

  return (
    <View style={styles.wrap}>
      {hideLabel ? null : (
        <Text variant="caption" color={colors.text.secondary}>
          {label}
        </Text>
      )}
      <View style={[styles.box, { borderColor, borderWidth: focused || error ? 1.5 : 1 }]}>
        <TextInput
          ref={ref}
          {...rest}
          accessibilityLabel={label}
          secureTextEntry={password ? hidden : rest.secureTextEntry}
          placeholderTextColor={colors.text.tertiary}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, style]}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}
            hitSlop={12}
          >
            {hidden ? (
              <Eye
                size={sizes.iconSmall}
                color={colors.text.tertiary}
                strokeWidth={sizes.iconStroke}
              />
            ) : (
              <EyeOff
                size={sizes.iconSmall}
                color={colors.text.tertiary}
                strokeWidth={sizes.iconStroke}
              />
            )}
          </Pressable>
        ) : trailing ? (
          <View style={styles.trailing}>{trailing}</View>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color={colors.accent.red} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  trailing: { justifyContent: 'center' },
  box: {
    height: sizes.control,
    borderRadius: radius.input,
    backgroundColor: colors.bg.card,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    // Lets the input shrink in half-width fields instead of pushing trailing icons out.
    minWidth: 0,
    height: '100%',
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text.primary,
  },
});
