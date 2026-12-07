import { Stack } from 'expo-router';
import { PaymentDraftProvider } from '@/lib/payment-draft';
import { colors } from '@/theme';

/** The Add Payment flow: details → method → card (scan or type)/check → review → result. */
export default function AddPaymentLayout() {
  return (
    <PaymentDraftProvider>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg.page } }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="card" />
        <Stack.Screen
          name="scan-card"
          options={{ animation: 'fade', contentStyle: { backgroundColor: '#000' } }}
        />
        <Stack.Screen name="check" />
        <Stack.Screen
          name="scan-check"
          options={{ animation: 'fade', contentStyle: { backgroundColor: '#000' } }}
        />
        <Stack.Screen name="review" />
        {/* No swipe back from the result: the payment is done. */}
        <Stack.Screen name="result" options={{ gestureEnabled: false }} />
      </Stack>
    </PaymentDraftProvider>
  );
}
