import { Menu } from 'lucide-react-native';
import { ScrollView, StyleSheet } from 'react-native';
import { useDrawer } from '@/lib/drawer';
import { colors, spacing } from '@/theme';
import { AppHeader, Card, headerIcon, Text, Screen } from '@/ui';

export default function HomeScreen() {
  const { openDrawer } = useDrawer();
  return (
    <Screen>
      <AppHeader
        title="Payments"
        subtitle="Hey Tech, here's your day"
        left={{ icon: <Menu {...headerIcon} />, onPress: openDrawer, label: 'Open menu' }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <Text variant="title">Dashboard</Text>
          <Text color={colors.text.secondary}>Coming next: today, goal ring, 7-day chart.</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.screen, gap: spacing.lg },
});
