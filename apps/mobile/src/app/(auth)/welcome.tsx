import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth/AuthProvider';
import { colors, fonts, spacing } from '@/theme';
import { Button, Text } from '@/ui';

/**
 * First screen when signed out, as in the Workiz app: "Let's get started!" with sign-up
 * and login. Sign-up isn't part of this demo, so it explains that instead.
 */
export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  const { state } = useAuth();
  const [note, setNote] = useState(false);

  // An expired session goes straight to Login, which explains what happened.
  if (state.status === 'signedOut' && state.reason === 'expired') return <Redirect href="/login" />;

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="dark" />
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
