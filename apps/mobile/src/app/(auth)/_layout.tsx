import { Stack } from 'expo-router';
import { colors } from '@/theme';

// The intro sits under Welcome, and Welcome under Login, so each back arrow returns a step.
export const unstable_settings = { initialRouteName: 'onboarding' };

/** Signed-out screens: intro slides, "Let's get started!", then "Welcome back" login. */
export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg.card } }}
    />
  );
}
