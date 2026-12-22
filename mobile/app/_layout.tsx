import * as React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { AppProvider, useApp } from '@/context/AppContext';
import { ToastOverlay } from '@/components/CredUI';
import { QuickActionModals } from '@/components/QuickActionModals';
import { VaultLockOverlay } from '@/components/VaultLockOverlay';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { user, initializing, theme, colors } = useApp();
  const segments = useSegments();
  const router = useRouter();

  React.useEffect(() => {
    if (fontsReady && !initializing) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsReady, initializing]);

  React.useEffect(() => {
    if (!fontsReady || initializing) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [user, initializing, fontsReady, segments, router]);

  if (!fontsReady || initializing) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: colors.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
        <ActivityIndicator size="small" color={colors.ink} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'fade_from_bottom',
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="people/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="loans/index" options={{ headerShown: false }} />
        <Stack.Screen name="loans/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="commitments" options={{ headerShown: false }} />
        <Stack.Screen name="wealth" options={{ headerShown: false }} />
        <Stack.Screen name="statement-import" options={{ headerShown: false }} />
        <Stack.Screen name="insights" options={{ headerShown: false }} />
        <Stack.Screen name="search" options={{ headerShown: false }} />
        <Stack.Screen name="sms-alerts" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ headerShown: false }} />
        <Stack.Screen name="new-transaction" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="parse-sms" options={{ headerShown: false, animation: 'none' }} />
        <Stack.Screen name="remind-person" options={{ headerShown: false, animation: 'none' }} />
      </Stack>
      <QuickActionModals />
      <VaultLockOverlay />
      <ToastOverlay />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  const fontsReady = fontsLoaded || Boolean(fontError);

  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootNavigator fontsReady={fontsReady} />
      </AppProvider>
    </SafeAreaProvider>
  );
}
