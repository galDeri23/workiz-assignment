import { SplashScreen } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import logo from '../../assets/images/splash-logo.png';
import tagline from '../../assets/images/splash-tagline.png';

/** Logo sizes in dp: the native splash shows it at 170 (fits Android 12's round icon area). */
const NATIVE_LOGO_WIDTH = 170;
const LOGO_WIDTH = 189;
const LOGO_RATIO = 579 / 192;
const TAGLINE_WIDTH = 230;
const TAGLINE_RATIO = 705 / 47;
/** Long enough to read the tagline, short enough not to be in the way. */
const MIN_VISIBLE_MS = 1400;

interface Props {
  /** The app underneath is ready (fonts loaded, session restored). */
  ready: boolean;
  onFinished: () => void;
}

/**
 * Picks up where the native splash leaves off (same white background, same logo
 * position), settles the logo to full size, shows the tagline, then fades into the app.
 */
export function LaunchScreen({ ready, onFinished }: Props) {
  const intro = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(1)).current;
  const [minTimeDone, setMinTimeDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMinTimeDone(true), MIN_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || !minTimeDone) return;
    Animated.timing(exit, {
      toValue: 0,
      duration: 350,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => finished && onFinished());
  }, [ready, minTimeDone, exit, onFinished]);

  const startIntro = () => {
    // The logo is on screen: swap the native splash for this view without a flash.
    void SplashScreen.hideAsync();
    Animated.timing(intro, {
      toValue: 1,
      duration: 550,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const logoScale = intro.interpolate({
    inputRange: [0, 1],
    outputRange: [NATIVE_LOGO_WIDTH / LOGO_WIDTH, 1],
  });
  const taglineShift = intro.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });

  return (
    <Animated.View
      style={[styles.screen, { opacity: exit }]}
      pointerEvents={ready ? 'none' : 'auto'}
      accessibilityLabel="Workiz. You need Workiz to grow."
      testID="launch-screen"
    >
      <Animated.View style={{ transform: [{ scale: logoScale }] }}>
        <Image
          source={logo}
          resizeMode="contain"
          style={styles.logo}
          onLoad={startIntro}
          onError={startIntro}
          accessibilityIgnoresInvertColors
        />
      </Animated.View>
      {/* Absolutely placed so the logo stays exactly where the native splash put it. */}
      <View style={styles.taglineSlot}>
        <Animated.Image
          source={tagline}
          resizeMode="contain"
          style={[styles.tagline, { opacity: intro, transform: [{ translateY: taglineShift }] }]}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: LOGO_WIDTH, height: LOGO_WIDTH / LOGO_RATIO },
  taglineSlot: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    marginTop: LOGO_WIDTH / LOGO_RATIO / 2 + 34,
    alignItems: 'center',
  },
  tagline: { width: TAGLINE_WIDTH, height: TAGLINE_WIDTH / TAGLINE_RATIO },
});
