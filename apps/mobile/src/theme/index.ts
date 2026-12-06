import { colors } from './colors';
import { fonts, typography } from './typography';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  screen: 24,
} as const;

export const radius = { input: 6, square: 8, card: 16, sheet: 24, pill: 999 } as const;

export const shadows = {
  card: {
    shadowColor: colors.header.bg,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  fab: {
    shadowColor: colors.header.bg,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
} as const;

export const sizes = { control: 56, fab: 64, icon: 24, iconSmall: 20, iconStroke: 1.75 } as const;

export const theme = { colors, fonts, typography, spacing, radius, shadows, sizes };
export { colors, fonts, typography };
export type { TypographyVariant } from './typography';
