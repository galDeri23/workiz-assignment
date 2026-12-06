import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppHeader, headerIcon, Text, Screen } from '@/ui';

export default function AddPaymentScreen() {
  return (
    <Screen>
      <AppHeader
        title="New payment"
        left={{ icon: <X {...headerIcon} />, onPress: () => router.back(), label: 'Close' }}
      />
      <View style={styles.content}>
        <Text color={colors.text.secondary}>Coming next: amount, customer and payment method.</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.screen },
});
