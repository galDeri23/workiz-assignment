import { Menu } from 'lucide-react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { useDrawer } from '@/lib/drawer';
import { colors, spacing } from '@/theme';
import { AppHeader, Card, headerIcon, Text, Screen } from '@/ui';

export default function PaymentsScreen() {
  const { openDrawer } = useDrawer();
  return (
    <Screen>
      <AppHeader
        title="Reports"
        left={{ icon: <Menu {...headerIcon} />, onPress: openDrawer, label: 'Open menu' }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <Text variant="title">Reports</Text>
          <Text color={colors.text.secondary}>Coming next: filters and the payment list.</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.screen, gap: spacing.lg },
});
