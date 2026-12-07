import { useEffect, useMemo } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions } from 'react-native';
import { colors } from '@/theme';

/** A point on the screen, in window coordinates. */
export interface ScreenPoint {
  x: number;
  y: number;
}

const RAIN = { count: 56, durationMs: 4200 };
const BURST = { count: 90, durationMs: 3400 };
/** Pixels per second²: pulls the burst back down after it pops. */
const GRAVITY = 360;
/** How fast the air slows the burst (per second). */
const DRAG = 2.6;
/** Points sampled along each piece's path (Animated interpolates between them). */
const STEPS = 12;

interface Piece {
  /** Path, sampled at STEPS + 1 even times. */
  xs: number[];
  ys: number[];
  delay: number;
  w: number;
  h: number;
  round: boolean;
  spin: number;
  color: string;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = (i: number) => colors.confetti[i % colors.confetti.length]!;

/**
 * Pops out of `origin` (a fan, mostly upward), slows in the air and falls with
 * gravity, swaying a little: the path of a thrown piece of paper.
 */
function burstPiece(origin: ScreenPoint, i: number): Piece {
  // -90° is straight up; every 7th piece goes downward so the burst is all around.
  const angle = ((rand(-170, -10) + (i % 7 === 0 ? 180 : 0)) * Math.PI) / 180;
  const speed = rand(420, 1050);
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const sway = rand(8, 22);
  const T = BURST.durationMs / 1000;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let s = 0; s <= STEPS; s++) {
    const t = (s / STEPS) * T;
    const slow = (1 - Math.exp(-DRAG * t)) / DRAG; // speed fading in the air
    xs.push(origin.x + vx * slow + Math.sin(t * 6 + i) * sway * (t / T));
    ys.push(origin.y + vy * slow + 0.5 * GRAVITY * t * t);
  }
  return {
    xs,
    ys,
    delay: rand(0, 0.06),
    w: rand(8, 13),
    h: rand(5, 8),
    round: i % 5 === 0,
    spin: (Math.random() > 0.5 ? 1 : -1) * rand(360, 900),
    color: pick(i),
  };
}

/** Drifts down the whole screen from above, swaying: for the daily goal. */
function rainPiece(width: number, height: number, i: number): Piece {
  const x = Math.random() * width;
  const drift = (Math.random() - 0.5) * 80;
  const sway = rand(12, 30);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let s = 0; s <= STEPS; s++) {
    const p = s / STEPS;
    xs.push(x + drift * p + Math.sin(p * Math.PI * 3 + i) * sway);
    ys.push(-20 + (height + 60) * p);
  }
  return {
    xs,
    ys,
    delay: Math.random() * 0.45,
    w: rand(8, 12),
    h: rand(5, 7),
    round: i % 5 === 0,
    spin: (Math.random() > 0.5 ? 1 : -1) * rand(180, 540),
    color: pick(i),
  };
}

/**
 * Confetti in deep colours; touches pass through. With `origin` it bursts out of
 * that point (the payment that just went through); without, it rains from the top
 * (the daily goal). Re-runs when `burstKey` changes.
 */
export function Confetti({ burstKey, origin }: { burstKey: number; origin?: ScreenPoint | null }) {
  const { width, height } = useWindowDimensions();
  // A fresh value per burst: reusing one that a native animation already drove to
  // the end left the second burst invisible.
  const t = useMemo(() => new Animated.Value(0), [burstKey]);
  const mode = origin ? BURST : RAIN;
  const ox = origin?.x;
  const oy = origin?.y;

  const pieces = useMemo(
    () =>
      Array.from({ length: mode.count }, (_, i) =>
        ox !== undefined && oy !== undefined
          ? burstPiece({ x: ox, y: oy }, i)
          : rainPiece(width, height, i),
      ),
    // burstKey is a dependency on purpose: a new random layout per burst.
    [burstKey, width, height, ox, oy],
  );

  useEffect(() => {
    if (burstKey === 0) return;
    Animated.timing(t, {
      toValue: 1,
      duration: mode.durationMs,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
  }, [burstKey, t, mode.durationMs]);

  if (burstKey === 0) return null;

  const steps = Array.from({ length: STEPS + 1 }, (_, s) => s / STEPS);
  return (
    <Animated.View key={burstKey} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const progress = t.interpolate({
          inputRange: [p.delay, 1],
          outputRange: [0, 1],
          extrapolate: 'clamp',
        });
        return (
          <Animated.View
            key={i}
            style={[
              styles.piece,
              {
                width: p.w,
                height: p.round ? p.w : p.h,
                borderRadius: p.round ? p.w / 2 : 1.5,
                backgroundColor: p.color,
                opacity: progress.interpolate({
                  inputRange: [0, 0.02, 0.8, 1],
                  outputRange: [0, 1, 1, 0],
                }),
                transform: [
                  { translateX: progress.interpolate({ inputRange: steps, outputRange: p.xs }) },
                  { translateY: progress.interpolate({ inputRange: steps, outputRange: p.ys }) },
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
                      outputRange: ['0deg', `${Math.abs(p.spin) * 1.5}deg`],
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  piece: {
    position: 'absolute',
    left: 0,
    top: 0,
    // A faint edge keeps the light pieces visible on white cards.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.12)',
  },
});
