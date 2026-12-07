import { router, Stack, usePathname } from 'expo-router';
import { CirclePlus, House, ReceiptText, Sparkles } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth/AuthProvider';
import { DrawerContext } from '@/lib/drawer';
import { colors } from '@/theme';
import { Drawer } from '@/ui';

export default function AppLayout() {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ctx = useMemo(() => ({ openDrawer: () => setOpen(true) }), []);
  const pathname = usePathname();
  const go = (href: '/' | '/payments' | '/assistant') => () => {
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
        // Same names and icons as the tab bar, plus the payment flow.
        items={[
          { label: 'Home', icon: House, onPress: go('/'), active: pathname === '/' },
          {
            label: 'Collect payment',
            icon: CirclePlus,
            onPress: () => {
              setOpen(false);
              router.push('/add-payment');
            },
            active: pathname.startsWith('/add-payment'),
          },
          {
            label: 'Ask Workiz',
            icon: Sparkles,
            onPress: go('/assistant'),
            active: pathname === '/assistant',
          },
          {
            label: 'Payments',
            icon: ReceiptText,
            onPress: go('/payments'),
            active: pathname === '/payments',
          },
        ]}
        onLogout={() => {
          setOpen(false);
          void signOut();
        }}
      />
    </DrawerContext>
  );
}
