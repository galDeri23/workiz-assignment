import { router } from 'expo-router';
import { Camera, ChevronLeft } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '@/theme';
import { AppHeader, EmptyState, headerIcon, Screen, Text } from '@/ui';

/** Check payments are scan-only (DECISIONS P5). The camera + OCR step is built next. */
export default function CheckScreen() {
  return (
    <Screen>
      <AppHeader
        title="Scan check"
        left={{
          icon: <ChevronLeft {...headerIcon} />,
          onPress: () => router.back(),
          label: 'Back',
        }}
      />
      <View style={styles.body}>
        <EmptyState
          icon={Camera}
          title="Check scanning is coming next"
          message="The camera and text recognition step is the next part of the build."
        />
        <Text variant="caption" color={colors.text.tertiary} style={styles.center}>
          Use a card payment for now.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.screen },
  center: { textAlign: 'center' },
});
