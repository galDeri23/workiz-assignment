import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '@/theme';
import { Text } from './Text';

interface Props {
  /** 0–1 */
  fill: number;
  label: string;
  caption: string;
  size?: number;
  /** Ring thickness. */
  stroke?: number;
}

const DEFAULT_STROKE = 12;

/** Yellow progress ring for the daily goal, animated when the value changes. */
export function GoalRing({ fill, label, caption, size = 120, stroke = DEFAULT_STROKE }: Props) {
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const progress = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const id = progress.addListener(({ value }) => setShown(value));
    Animated.timing(progress, {
      toValue: fill,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => progress.removeListener(id);
  }, [fill, progress]);

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Daily goal ${label}`}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fill * 100) }}
    >
      <Svg width={size} height={size} style={styles.svg}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.bg.muted}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.brand.yellow}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - shown)}
        />
      </Svg>
      <View style={styles.center}>
        <Text variant="h2" numeric>
          {label}
        </Text>
        <Text variant="caption" color={colors.text.secondary}>
          {caption}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Start the stroke at 12 o'clock. Rotating the view (not the SVG node) works the same on all platforms.
  svg: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
