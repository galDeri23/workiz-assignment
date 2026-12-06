import { router, Stack } from 'expo-router';
import { BarChart3, Home } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthProvider';
import { DrawerContext } from '@/lib/drawer';
import { colors } from '@/theme';
import { Drawer } from '@/ui';

export default function AppLayout() {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ctx = useMemo(() => ({ openDrawer: () => setOpen(true) }), []);
  const go = (href: '/' | '/payments') => () => {
    setOpen(false);
    router.navigate(href);
  };

  return (
    <DrawerContext value={ctx}>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg.page } }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add-payment" options={{ presentation: 'modal' }} />
      </Stack>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        name="Tech"
        subtitle="Workiz Payments"
        items={[
          { label: 'Home', icon: Home, onPress: go('/') },
          { label: 'Reports', icon: BarChart3, onPress: go('/payments') },
        ]}
        onLogout={() => {
          setOpen(false);
          void signOut();
        }}
      />
    </DrawerContext>
  );
}
