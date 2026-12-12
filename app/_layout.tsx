import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useGlobalSearchParams,
  useRouter,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { GlobalCallOverlay } from '@/src/components/bluelines/GlobalCallOverlay';
import { DesktopShell } from '@/src/components/desktop/DesktopShell';
import {
  installWebAlertPolyfill,
  WebAlertHost,
} from '@/src/components/common/WebAlertHost';
import { ensureBluelinesPolyfills } from '@/src/services/bluelines/polyfills';
import { useAuthStore } from '@/src/store/authStore';
import { usePreferencesStore } from '@/src/store/preferencesStore';
import { AppThemeProvider, useAppTheme } from '@/src/theme/ThemeContext';

ensureBluelinesPolyfills();
installWebAlertPolyfill();

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
      gcTime: 1000 * 60 * 30,
      refetchOnWindowFocus: false,
    },
  },
});

export default function RootLayout() {
  const restore = useAuthStore((s) => s.restore);
  const status = useAuthStore((s) => s.status);
  const prefsHydrated = usePreferencesStore((s) => s._hasHydrated);

  useEffect(() => {
    restore().finally(() => {
      SplashScreen.hideAsync().catch(() => undefined);
    });
  }, [restore]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <AppThemeProvider>
          <RootNavigator
            ready={status !== 'idle' && status !== 'restoring' && prefsHydrated}
          />
          <WebAlertHost />
        </AppThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator({ ready }: { ready: boolean }) {
  const { isDark, palette } = useAppTheme();
  const status = useAuthStore((s) => s.status);
  const lastActiveTab = usePreferencesStore((s) => s.lastActiveTab);
  const segments = useSegments();
  const { addAccount } = useGlobalSearchParams<{ addAccount?: string }>();
  const router = useRouter();
  const initialRestoredRef = useRef(false);

  useEffect(() => {
    if (!ready) return;
    const inLogin = segments[0] === 'login';
    const inPublicRoute =
      inLogin || segments[0] === 'legal' || segments[0] === 'oauth-callback';

    if (status === 'unauthenticated') {
      initialRestoredRef.current = false;
      if (!inPublicRoute) {
        router.replace('/login');
      }
      return;
    }

    if (status === 'authenticated') {
      const target =
        lastActiveTab === 'index' ? '/(tabs)' : (`/(tabs)/${lastActiveTab}` as const);
      if (inLogin && addAccount !== '1') {
        initialRestoredRef.current = true;
        router.replace(target);
      } else if (!inLogin && !initialRestoredRef.current) {
        initialRestoredRef.current = true;
        if (lastActiveTab !== 'index' && segments[0] === '(tabs)') {
          router.replace(target);
        }
      }
    }
  }, [ready, status, segments, addAccount, router, lastActiveTab]);

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: palette.surface,
        }}>
        <ActivityIndicator size="large" color={palette.brandGreen} />
      </View>
    );
  }

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <DesktopShell>
        <Stack
          screenOptions={{
            headerShown: false,
            gestureEnabled: true,
            fullScreenGestureEnabled: true,
          }}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
          <Stack.Screen name="oauth-callback" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="room/feed/[uri]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="room/dm/[convoId]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="room/bluelines-chat/[did]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="room/dm/info/[convoId]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="room/hashtag/[tag]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="room/search/[q]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="profile/[did]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="profile/follows"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="feeds/discover"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="thread/[uri]"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="post/interactions"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="bookmarks"
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="compose"
            options={{ presentation: 'modal', headerShown: false }}
          />
        </Stack>
      </DesktopShell>
      <GlobalCallOverlay />
    </ThemeProvider>
  );
}
