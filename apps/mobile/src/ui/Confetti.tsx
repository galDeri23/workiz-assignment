import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';
import { colors } from '@/theme';

const PALETTE = [
  colors.brand.yellow,
  colors.dot.green,
  colors.dot.blue,
  colors.dot.orange,
  colors.dot.purple,
];
const COUNT = 36;

/** A short confetti burst, used when the daily goal is reached. Re-runs when `burstKey` changes. */
export function Confetti({ burstKey }: { burstKey: number }) {
  const { width, height } = useWindowDimensions();
  const t = useRef(new Animated.Value(0)).current;

  const pieces = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        x: Math.random() * width,
        drift: (Math.random() - 0.5) * 120,
        delay: Math.random() * 0.25,
        size: 6 + Math.random() * 6,
        spin: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 360),
        color: PALETTE[i % PALETTE.length]!,
      })),
    // burstKey is a dependency on purpose: a new random layout per burst.
    [burstKey, width],
  );

  useEffect(() => {
    if (burstKey === 0) return;
    t.setValue(0);
    Animated.timing(t, {
      toValue: 1,
      duration: 1800,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [burstKey, t]);

  if (burstKey === 0) return null;

  return (
    <Animated.View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const progress = t.interpolate({
          inputRange: [p.delay, 1],
          outputRange: [0, 1],
          extrapolate: 'clamp',
        });
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: p.x,
              top: -20,
              width: p.size,
              height: p.size * 0.5,
              borderRadius: 1,
              backgroundColor: p.color,
              opacity: progress.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, height * 0.7],
                  }),
                },
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, p.drift],
                  }),
                },
                {
                  rotate: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', `${p.spin}deg`],
                  }),
                },
              ],
            }}
          />
        );
      })}
    </Animated.View>
  );
}
