import { Stack } from 'expo-router';
import { colors } from '@/theme';

// Welcome always sits under Login, so Login's back arrow returns to it.
export const unstable_settings = { initialRouteName: 'welcome' };

/** Signed-out screens: "Let's get started!" then "Welcome back" login. */
export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg.card } }}
    />
  );
}
