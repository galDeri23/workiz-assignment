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
const COUNT = 42;
/** Long and slow on purpose: a gentle drift in the background, not a blast. */
const DURATION_MS = 4200;

/**
 * Gentle confetti that drifts down the whole screen and sways side to side, for a
 * successful payment or the daily goal. Touches pass through. Re-runs when
 * `burstKey` changes.
 */
export function Confetti({ burstKey }: { burstKey: number }) {
  const { width, height } = useWindowDimensions();
  const t = useRef(new Animated.Value(0)).current;

  const pieces = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        x: Math.random() * width,
        drift: (Math.random() - 0.5) * 80,
        sway: 12 + Math.random() * 18,
        // Staggered starts keep it falling for a while instead of one wave.
        delay: Math.random() * 0.45,
        size: 6 + Math.random() * 5,
        opacity: 0.55 + Math.random() * 0.35,
        spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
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
      duration: DURATION_MS,
      easing: Easing.linear,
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
              opacity: progress.interpolate({
                inputRange: [0, 0.05, 0.75, 1],
                outputRange: [0, p.opacity, p.opacity, 0],
              }),
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, height + 40],
                  }),
                },
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 0.25, 0.5, 0.75, 1],
                    outputRange: [0, p.sway, p.drift / 2, p.drift / 2 - p.sway, p.drift],
                  }),
                },
                {
                  rotate: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', `${p.spin}deg`],
                  }),
                },
                // Flutter: the piece flips as it falls, like paper.
                {
                  rotateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', `${Math.abs(p.spin) * 2}deg`],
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
