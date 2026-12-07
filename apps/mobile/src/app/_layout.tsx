import {
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/poppins';
import { QueryClientProvider } from '@tanstack/react-query';
import { DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { AuthProvider, useAuth } from '@/lib/auth/AuthProvider';
import { queryClient } from '@/lib/query-client';
import { colors } from '@/theme';
import { LaunchScreen } from '@/ui/LaunchScreen';

void SplashScreen.preventAutoHideAsync();

/** Navigation containers paint this behind every screen. */
const navigationTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.bg.page, card: colors.bg.card },
};

function RootNavigator({ ready, signedIn }: { ready: boolean; signedIn: boolean }) {
  // The app mounts under the launch screen as soon as it's ready, so the fade reveals
  // a finished Login or Home screen. The launch screen hides the native splash itself.
  return ready ? (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg.page } }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  ) : null;
}

/** Shows the branded launch screen over the app until it's ready, then fades out. */
function LaunchGate() {
  const { state } = useAuth();
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
  });
  const [launched, setLaunched] = useState(false);
  const ready = fontsLoaded && state.status !== 'restoring';
  return (
    <>
      <StatusBar style={launched ? 'light' : 'dark'} />
      <RootNavigator ready={ready} signedIn={state.status === 'signedIn'} />
      {launched ? null : <LaunchScreen ready={ready} onFinished={() => setLaunched(true)} />}
    </>
  );
}

export default function RootLayout() {
  return (
    <KeyboardProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={navigationTheme}>
          <AuthProvider>
            <LaunchGate />
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </KeyboardProvider>
  );
}
