import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ForceUpdate } from '@/components/force-update';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { colors } from '@/lib/theme';

function RootNavigator() {
  const { forceUpdate, minVersion } = useAuth();
  if (forceUpdate) return <ForceUpdate minVersion={minVersion} />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.ink800,
        headerTitleStyle: { fontWeight: '600' },
        contentStyle: { backgroundColor: colors.ink50 },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Trust Bazar' }} />
      <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ title: 'Log in' }} />
      <Stack.Screen name="search" options={{ title: 'Search' }} />
      <Stack.Screen name="category/[slug]" options={{ title: 'Category' }} />
      <Stack.Screen name="listings/[id]" options={{ title: 'Listing' }} />
      <Stack.Screen name="chat/index" options={{ title: 'Messages' }} />
      <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
      <Stack.Screen name="offer/[threadId]" options={{ title: 'Make an offer', presentation: 'modal' }} />
      <Stack.Screen name="kyc" options={{ title: 'Verification' }} />
      <Stack.Screen name="seller/index" options={{ title: 'Seller dashboard' }} />
      <Stack.Screen name="seller/new" options={{ title: 'New listing' }} />
      <Stack.Screen name="seller/[id]" options={{ title: 'Edit listing' }} />
      <Stack.Screen name="boost/[listingId]" options={{ title: 'Boost listing' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="me/index" options={{ title: 'Profile' }} />
      <Stack.Screen name="support/index" options={{ title: 'Support' }} />
      <Stack.Screen name="support/[id]" options={{ title: 'Ticket' }} />
      <Stack.Screen name="appeals" options={{ title: 'Appeal' }} />
      <Stack.Screen name="enforcement" options={{ title: 'Account status' }} />
    </Stack>
  );
}

export default function Layout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
