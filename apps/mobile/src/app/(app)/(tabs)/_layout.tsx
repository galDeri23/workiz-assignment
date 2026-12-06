import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { House, ReceiptText } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { colors, sizes, spacing } from '@/theme';
import { Fab, TabBar } from '@/ui';

const TAB_BAR_HEIGHT = 64;

export default function TabsLayout() {
  return (
    <View style={styles.flex}>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg.page } }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, focused }) => (
              <House
                color={color}
                size={sizes.icon}
                strokeWidth={focused ? 2.25 : sizes.iconStroke}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="payments"
          options={{
            title: 'Payments',
            tabBarIcon: ({ color, focused }) => (
              <ReceiptText
                color={color}
                size={sizes.icon}
                strokeWidth={focused ? 2.25 : sizes.iconStroke}
              />
            ),
          }}
        />
      </Tabs>
      <View style={styles.fab} pointerEvents="box-none">
        <Fab label="Add payment" onPress={() => router.push('/add-payment')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fab: { position: 'absolute', right: spacing.xl, bottom: TAB_BAR_HEIGHT + spacing.xl },
});
