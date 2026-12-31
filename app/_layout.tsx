import React, { useEffect } from 'react';
import { ActivityIndicator, LogBox, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider, useAuth } from '@/lib/authContext';
import { queryClient, queryPersister } from '@/lib/queryClient';
import { useForegroundSync, useRealtimeSync } from '@/services/syncService';
import { UploadQueueBanner } from '@/components/UploadQueueBanner';
import { ThemeProvider, useTheme } from '@/lib/theme';

// Mirror Expo's Expo.fx suppression for standard Gradle debug builds (never runs in release builds).
if (__DEV__ && LogBox?.ignoreLogs) {
  LogBox.ignoreLogs([/Open debugger to view warnings/]);
}

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const { session, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const userId = session?.user?.id ?? null;

  useRealtimeSync(userId);
  useForegroundSync(userId);

  // Route auth gate cleanly
  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!session && !inAuthGroup) {
      router.replace('/(auth)/sign-in');
    } else if (session && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [session, loading, segments, router]);

  // Handle savor://join/CODE deep links
  useEffect(() => {
    function handleUrl(url: string | null) {
      if (!url || !session) return;
      const parsed = Linking.parse(url);
      if (parsed.hostname === 'join' && parsed.path) {
        const code = parsed.path.replace(/^\//, '').toUpperCase();
        if (code) router.push(`/join/${code}`);
      } else if (parsed.path?.startsWith('join/')) {
        const code = parsed.path.slice(5).toUpperCase();
        if (code) router.push(`/join/${code}`);
      }
    }

    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
  }, [session, router]);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.bg,
        }}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <UploadQueueBanner />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(auth)/sign-in" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="recipe/[id]" />
        <Stack.Screen name="recipe/edit/[id]" />
        <Stack.Screen name="recipe/history/[id]" />
        <Stack.Screen name="group/new" />
        <Stack.Screen name="group/[id]" />
        <Stack.Screen name="join/[code]" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: queryPersister }}
      >
        <ThemeProvider>
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </ThemeProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}
