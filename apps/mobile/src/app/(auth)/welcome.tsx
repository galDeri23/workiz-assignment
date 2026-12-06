import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, spacing } from '@/theme';
import { Button, Text } from '@/ui';

/**
 * "Let's get started!" after the intro slides, as in the Workiz app: sign-up or login.
 * Sign-up isn't part of this demo, so it explains that instead. X goes back to the intro.
 */
export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState(false);

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="dark" />
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/onboarding'))}
        accessibilityRole="button"
        accessibilityLabel="Close"
        hitSlop={12}
        style={styles.close}
        testID="welcome-close"
      >
        <X size={30} color={colors.text.primary} strokeWidth={1.5} />
      </Pressable>
      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header">
          {'LET’S\nGET\nSTARTED!'}
        </Text>
        <Text style={styles.subtitle}>
          To create the best experience, choose how you&apos;d like to proceed
        </Text>
        <View style={styles.buttons}>
          <Button
            title="Sign me up for a new account"
            onPress={() => setNote(true)}
            testID="welcome-signup"
          />
          <Button
            title="Login"
            variant="outline"
            onPress={() => router.push('/login')}
            testID="welcome-login"
          />
        </View>
        {note ? (
          <Text
            variant="caption"
            color={colors.pill.info.fg}
            style={styles.note}
            accessibilityLiveRegion="polite"
          >
            Sign-up isn&apos;t part of this demo. Tap Login and use the demo account.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.card },
  close: { alignSelf: 'flex-start', padding: spacing.lg, marginLeft: spacing.xs },
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.screen },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: 64,
    lineHeight: 66,
    letterSpacing: -1,
    color: colors.text.primary,
    paddingHorizontal: spacing.lg,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 18,
    lineHeight: 26,
    color: colors.text.primary,
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  buttons: { gap: spacing.lg, marginTop: spacing.xxxl },
  note: { textAlign: 'center', marginTop: spacing.lg },
});
