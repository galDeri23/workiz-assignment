/** Pixel-sampled from the Workiz app (DESIGN_SYSTEM §2). Never hard-code hex values in components. */
export const colors = {
  brand: { yellow: '#F9D400', yellowPressed: '#D9B400', yellowTint: '#FDF1B3' },
  header: { bg: '#3B4B52' },
  bg: { page: '#F3F6F7', card: '#FFFFFF', muted: '#DEE2E3', segment: '#EEEEEF' },
  text: {
    primary: '#3B4B52',
    secondary: '#566D76',
    tertiary: '#768287',
    overline: '#9EA6AA',
    onDark: '#FFFFFF',
    link: '#6AA8EE',
  },
  accent: { blue: '#6AA8EE', blueTint: '#E5F1FE', green: '#50D58C', red: '#F45E44' },
  border: { input: '#9EA6AA', divider: '#E2E4E5' },
  dot: {
    green: '#3ACF7D',
    blue: '#6AA8EE',
    orange: '#FAAB33',
    purple: '#D574E4',
    yellow: '#F9D400',
  },
  /** The "DONE" cover on a just-paid card: soft green, see-through a little. */
  done: { bg: 'rgba(221, 247, 233, 0.94)', fg: '#1E9E5A' },
  /** Confetti: deep, saturated so it reads over white cards and the slate header. */
  confetti: ['#F9D400', '#1FB866', '#2F7FE0', '#F28C00', '#B54CD1', '#E8452C'],
  /** Heatmap shades, none → busiest: grey, then Workiz yellow getting deeper. */
  heat: ['#EEEEEF', '#FDF1B3', '#FBE479', '#F9D400', '#D9B400'],
  pill: {
    neutral: { bg: '#DEE2E3', fg: '#3B4B52' },
    purple: { bg: '#F6E3F9', fg: '#D574E4' },
    success: { bg: '#DDF7E9', fg: '#1E9E5A' },
    danger: { bg: '#FDE3DE', fg: '#D2432B' },
    info: { bg: '#E5F1FE', fg: '#3E86D8' },
  },
} as const;
