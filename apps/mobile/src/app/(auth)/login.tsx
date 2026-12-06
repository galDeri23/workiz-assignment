import { zodResolver } from '@hookform/resolvers/zod';
import { LoginRequestSchema } from '@workiz/shared';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ChevronLeft } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { z } from 'zod';
import { ApiRequestError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthProvider';
import { colors, fonts, radius, spacing } from '@/theme';
import { Button, Text, TextField } from '@/ui';
import { AppleIcon, GoogleIcon } from '@/ui/BrandIcons';
import { WorkizLogo } from '@/ui/WorkizLogo';

type FormInput = z.input<typeof LoginRequestSchema>;
type FormOutput = z.output<typeof LoginRequestSchema>;

const DEMO = { email: 'tech@workiz.com', password: 'Workiz123!' };
const notInDemo = (what: string) =>
  `${what} isn't part of this demo. Tap "Use demo account" instead.`;

/** Workiz "Welcome back" login. Only email + password works; the server checks it. */
export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { state, signIn } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);
  const [formError, setFormError] = useState<string | null>(
    state.status === 'signedOut' && state.reason === 'expired'
      ? 'Your session has expired. Please log in again.'
      : null,
  );
  const [note, setNote] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setNote(null);
    try {
      await signIn(values);
    } catch (err) {
      if (err instanceof ApiRequestError && err.fields) {
        for (const [field, message] of Object.entries(err.fields)) {
          setError(field as keyof FormInput, { message });
        }
      } else {
        setFormError(err instanceof Error ? err.message : 'Something went wrong');
      }
    }
  });

  const back = () => (router.canGoBack() ? router.back() : router.replace('/welcome'));

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <Pressable
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          style={styles.back}
        >
          <ChevronLeft size={30} color={colors.text.primary} strokeWidth={1.5} />
        </Pressable>

        <View style={styles.head}>
          <View style={styles.logo}>
            <WorkizLogo width={132} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Welcome back
          </Text>
          <Text style={styles.subtitle}>Sign in to continue</Text>
        </View>

        <View style={styles.form}>
          {formError ? (
            <View style={styles.banner} accessibilityLiveRegion="polite">
              <Text variant="caption" color={colors.pill.danger.fg}>
                {formError}
              </Text>
            </View>
          ) : null}

          <Controller
            control={control}
            name="email"
            render={({ field }) => (
              <TextField
                label="Your business email"
                hideLabel
                placeholder="Your business email"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="next"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                onSubmitEditing={() => passwordRef.current?.focus()}
                error={errors.email?.message}
                testID="login-email"
              />
            )}
          />
          <Controller
            control={control}
            name="password"
            render={({ field }) => (
              <TextField
                ref={passwordRef}
                label="Password"
                hideLabel
                placeholder="Password"
                password
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="go"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                onSubmitEditing={() => void onSubmit()}
                error={errors.password?.message}
                testID="login-password"
              />
            )}
          />

          <Button
            title="Login"
            onPress={() => void onSubmit()}
            loading={isSubmitting}
            testID="login-submit"
          />

          <View style={styles.links}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setValue('email', DEMO.email, { shouldValidate: false });
                setValue('password', DEMO.password, { shouldValidate: false });
                setNote(null);
              }}
              hitSlop={8}
            >
              <Text style={styles.link}>Use demo account</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setNote(`Password reset isn't part of this demo.`)}
              hitSlop={8}
            >
              <Text style={[styles.link, styles.underline]}>Forgot password?</Text>
            </Pressable>
          </View>

          {note ? (
            <Text
              variant="caption"
              color={colors.pill.info.fg}
              style={styles.note}
              accessibilityLiveRegion="polite"
            >
              {note}
            </Text>
          ) : null}
        </View>

        <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no">
          <View style={styles.orLine} />
          <Text color={colors.text.tertiary}>OR</Text>
          <View style={styles.orLine} />
        </View>

        <View style={styles.social}>
          <SocialButton
            icon={<GoogleIcon />}
            title="Login with Google"
            onPress={() => setNote(notInDemo('Google sign-in'))}
            border={colors.border.input}
          />
          <SocialButton
            icon={<AppleIcon />}
            title="Sign in with Apple"
            onPress={() => setNote(notInDemo('Apple sign-in'))}
            border="#000000"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function SocialButton({
  icon,
  title,
  onPress,
  border,
}: {
  icon: ReactNode;
  title: string;
  onPress: () => void;
  border: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.socialButton,
        { borderColor: border },
        pressed && styles.pressed,
      ]}
    >
      {icon}
      <Text style={styles.socialText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg.card },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.screen },
  back: { alignSelf: 'flex-start', paddingVertical: spacing.lg },
  head: { alignItems: 'center', gap: spacing.xs, marginTop: spacing.md },
  logo: { marginBottom: spacing.lg },
  title: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 38, color: colors.text.primary },
  subtitle: { fontFamily: fonts.regular, fontSize: 18, color: colors.border.input },
  form: { gap: spacing.lg, marginTop: spacing.xxxl },
  banner: {
    backgroundColor: colors.pill.danger.bg,
    borderRadius: radius.square,
    padding: spacing.md,
  },
  links: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text.link },
  underline: { textDecorationLine: 'underline' },
  note: { textAlign: 'center' },
  or: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    marginTop: spacing.xxxl,
  },
  orLine: { flex: 1, height: 1, backgroundColor: colors.border.divider },
  social: { gap: spacing.lg, marginTop: spacing.xxxl },
  socialButton: {
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.bg.card,
  },
  socialText: { fontFamily: fonts.semibold, fontSize: 18, color: '#000000' },
  pressed: { opacity: 0.7 },
});
