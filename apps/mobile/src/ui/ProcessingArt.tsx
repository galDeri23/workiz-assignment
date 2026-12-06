import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';

const SIZE = 260;
const RING = 8;
const R = SIZE / 2 - RING;

/**
 * "Processing payment…" art from the Workiz card-reader screen: a yellow disc with a
 * spinning blue ring, and the card (or check) being charged inside it.
 */
export function ProcessingArt({ method }: { method: 'card' | 'check' }) {
  const spin = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    spinLoop.start();
    floatLoop.start();
    return () => {
      spinLoop.stop();
      floatLoop.stop();
    };
  }, [spin, float]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const lift = float.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const circumference = 2 * Math.PI * R;

  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no">
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R - RING} fill={colors.brand.yellow} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }] }]}>
        <Svg width={SIZE} height={SIZE}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={colors.accent.blue}
            strokeWidth={RING}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference * 0.82} ${circumference * 0.18}`}
          />
        </Svg>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateY: lift }] }}>
        <Svg width={170} height={120} viewBox="0 0 170 120">
          {method === 'card' ? <CardDrawing /> : <CheckDrawing />}
        </Svg>
      </Animated.View>
      <View style={styles.shadow} />
    </View>
  );
}

const STROKE = colors.text.primary;

function CardDrawing() {
  return (
    <G>
      <Rect
        x={14}
        y={14}
        width={142}
        height={92}
        rx={12}
        fill="#FFFFFF"
        stroke={STROKE}
        strokeWidth={3}
      />
      <Rect x={14} y={34} width={142} height={14} fill={colors.text.primary} />
      <Rect
        x={30}
        y={60}
        width={26}
        height={20}
        rx={4}
        fill={colors.brand.yellow}
        stroke={STROKE}
        strokeWidth={2}
      />
      <Rect x={30} y={88} width={60} height={6} rx={3} fill={colors.bg.muted} />
      <Path
        d="M120 62 q8 8 0 16 M128 56 q14 14 0 28 M136 50 q20 20 0 40"
        stroke={colors.dot.green}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
    </G>
  );
}

function CheckDrawing() {
  return (
    <G>
      <Rect
        x={6}
        y={22}
        width={158}
        height={78}
        rx={8}
        fill="#FFFFFF"
        stroke={STROKE}
        strokeWidth={3}
      />
      <Rect x={18} y={34} width={56} height={6} rx={3} fill={colors.bg.muted} />
      <Rect x={130} y={34} width={22} height={6} rx={3} fill={colors.bg.muted} />
      <Rect x={18} y={52} width={100} height={6} rx={3} fill={colors.bg.muted} />
      <Rect
        x={124}
        y={50}
        width={28}
        height={12}
        rx={3}
        fill="none"
        stroke={STROKE}
        strokeWidth={2}
      />
      <Path d="M18 72 h90" stroke={STROKE} strokeWidth={2} strokeLinecap="round" />
      <Rect x={18} y={82} width={96} height={8} rx={4} fill={colors.brand.yellow} />
    </G>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  shadow: {
    position: 'absolute',
    bottom: 56,
    width: 110,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(59, 75, 82, 0.15)',
  },
});
