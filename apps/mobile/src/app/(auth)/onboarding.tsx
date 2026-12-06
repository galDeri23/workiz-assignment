import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  FlatList,
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth/AuthProvider';
import { colors, fonts, spacing } from '@/theme';
import { Button, Text } from '@/ui';
import clients from '../../../assets/images/onboarding-2.png';
import paid from '../../../assets/images/onboarding-3.png';
import team from '../../../assets/images/onboarding-1.png';

interface Slide {
  key: string;
  image: ImageSourcePropType;
  title: string;
  body: string;
}

const SLIDES: Slide[] = [
  {
    key: 'team',
    image: team,
    title: 'Keep your team organized',
    body: 'Schedule jobs, assign teammates, and send automatic reminders',
  },
  {
    key: 'clients',
    image: clients,
    title: 'Manage your clients',
    body: 'Access all of your clients, calls and messages from one complete app',
  },
  {
    key: 'paid',
    image: paid,
    title: 'Invoice and get paid',
    body: 'Create customizable invoices and get paid with ease using WorkizPay',
  },
];

/** Illustrations are 706×610 px at 3×. */
const ART_WIDTH = 235;
const ART_HEIGHT = (ART_WIDTH * 610) / 706;

/**
 * Workiz intro carousel, the first thing a signed-out user sees after the launch screen.
 * Swipe or tap Next; Next on the last slide goes to "Let's get started".
 */
export default function OnboardingScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { state } = useAuth();
  const list = useRef<FlatList<Slide>>(null);
  const [index, setIndex] = useState(0);

  // An expired session goes straight to Login, which explains what happened.
  if (state.status === 'signedOut' && state.reason === 'expired') return <Redirect href="/login" />;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== index) setIndex(i);
  };
  const next = () => {
    if (index < SLIDES.length - 1) {
      list.current?.scrollToIndex({ index: index + 1, animated: true });
      setIndex(index + 1);
    } else router.push('/welcome');
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <FlatList
        ref={list}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        testID="onboarding"
        renderItem={({ item }) => (
          <View style={[styles.slide, { width, paddingTop: height * 0.23 }]}>
            <Image
              source={item.image}
              style={styles.art}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <Text style={styles.title} accessibilityRole="header">
              {item.title}
            </Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        )}
      />

      <View
        style={[styles.dots, { top: height * 0.725 }]}
        accessibilityLabel={`Page ${index + 1} of ${SLIDES.length}`}
      >
        {SLIDES.map((s, i) => (
          <View key={s.key} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.xl }]}
      >
        <Button title="Next" onPress={next} testID="onboarding-next" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.card },
  slide: { alignItems: 'center', paddingHorizontal: spacing.xxl },
  art: { width: ART_WIDTH, height: ART_HEIGHT },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 22,
    lineHeight: 30,
    color: colors.text.primary,
    textAlign: 'center',
    marginTop: 64,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 17,
    lineHeight: 24,
    color: colors.text.primary,
    textAlign: 'center',
    marginTop: spacing.lg,
    maxWidth: 300,
  },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border.input },
  dotActive: { backgroundColor: colors.text.primary },
  footer: { paddingHorizontal: spacing.screen },
});
