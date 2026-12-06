import { zodResolver } from '@hookform/resolvers/zod';
import { LoginRequestSchema } from '@workiz/shared';
import { useRef, useState } from 'react';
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
import { colors, radius, shadows, spacing } from '@/theme';
import { Button, Text, TextField } from '@/ui';

type FormInput = z.input<typeof LoginRequestSchema>;
type FormOutput = z.output<typeof LoginRequestSchema>;

const DEMO = { email: 'tech@workiz.com', password: 'Workiz123!' };

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { state, signIn } = useAuth();
  const passwordRef = useRef<TextInputInstance>(null);
  const [formError, setFormError] = useState<string | null>(
    state.status === 'signedOut' && state.reason === 'expired'
      ? 'Your session has expired. Please log in again.'
      : null,
  );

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

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <View style={[styles.hero, { paddingTop: insets.top + spacing.xxxl }]}>
          <Text variant="display" color={colors.brand.yellow} style={styles.wordmark}>
            workiz
          </Text>
          <Text variant="title" color={colors.text.onDark}>
            Payments
          </Text>
          <Text color={colors.text.onDark} style={styles.tagline}>
            Collect card and check payments in the field.
          </Text>
        </View>

        <View style={styles.card}>
          <Text variant="h2">Log in</Text>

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
                label="Email"
                placeholder="you@company.com"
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
            title="Log in"
            onPress={() => void onSubmit()}
            loading={isSubmitting}
            testID="login-submit"
          />

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setValue('email', DEMO.email, { shouldValidate: false });
              setValue('password', DEMO.password, { shouldValidate: false });
            }}
            hitSlop={8}
            style={styles.demo}
          >
            <Text variant="caption" color={colors.text.link}>
              Use demo account
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.header.bg },
  scroll: { flexGrow: 1 },
  hero: { paddingHorizontal: spacing.screen, paddingBottom: spacing.xxxl, gap: spacing.xs },
  wordmark: { fontSize: 44, lineHeight: 52, letterSpacing: -1 },
  tagline: { marginTop: spacing.sm, opacity: 0.85 },
  card: {
    flexGrow: 1,
    backgroundColor: colors.bg.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: spacing.screen,
    paddingTop: spacing.xxl,
    gap: spacing.lg,
    ...shadows.card,
  },
  banner: {
    backgroundColor: colors.pill.danger.bg,
    borderRadius: radius.square,
    padding: spacing.md,
  },
  demo: { alignSelf: 'center', paddingVertical: spacing.sm },
});
