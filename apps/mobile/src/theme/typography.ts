import type { TextStyle } from 'react-native';

/** Android needs one family per weight, so weights map to font files, not fontWeight. */
export const fonts = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semibold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
  extrabold: 'Poppins_800ExtraBold',
} as const;

/** DESIGN_SYSTEM §3 */
export const typography = {
  headerTitle: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  display: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 40 },
  h1: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30 },
  h2: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26 },
  title: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  overline: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  tabLabel: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  button: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
