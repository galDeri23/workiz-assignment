import { Text as RNText, type TextProps } from 'react-native';
import { colors, typography, type TypographyVariant } from '@/theme';

interface Props extends TextProps {
  variant?: TypographyVariant;
  color?: string;
  /** Tabular digits, for amounts. */
  numeric?: boolean;
}

export function Text({
  variant = 'body',
  color = colors.text.primary,
  numeric,
  style,
  ...rest
}: Props) {
  return (
    <RNText
      {...rest}
      style={[typography[variant], { color }, numeric && { fontVariant: ['tabular-nums'] }, style]}
    />
  );
}
