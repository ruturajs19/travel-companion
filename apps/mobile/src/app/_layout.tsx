import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRouter,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BrandColors, usePalette } from '@/constants/palette';
import { ChatNotifier } from '@/components/chat/chat-notifier';
import { AuthProvider, useAuth } from '@/context/auth-context';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootNavigator(): React.ReactElement {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const palette = usePalette();

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [isLoading]);

  useEffect(() => {
    if (isLoading) return;

    const segmentList = segments as string[];
    const inAuthGroup = segmentList[0] === '(auth)';
    const onPublicBlog = segmentList[0] === 'blog';
    const onDiscover =
      segmentList[0] === '(tabs)' && segmentList[1] === 'discover';

    if (!user && !inAuthGroup && !onPublicBlog && !onDiscover) {
      router.replace('/(auth)/sign-in');
    } else if (user && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isLoading, user, segments, router]);

  if (isLoading) {
    return (
      <View
        style={[styles.loading, { backgroundColor: palette.background }]}
      >
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: palette.card },
          headerTintColor: palette.foreground,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.background },
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="trips/new"
          options={{
            title: 'Plan a Trip',
            presentation: 'modal',
          }}
        />
        <Stack.Screen
          name="trips/[id]"
          options={{
            title: 'Trip Itinerary',
            headerBackTitle: 'Trips',
          }}
        />
        <Stack.Screen
          name="blog/[slug]"
          options={{
            title: 'Travel Story',
            headerBackTitle: 'Discover',
          }}
        />
        <Stack.Screen
          name="chat/[id]"
          options={{
            title: 'Chat',
            headerBackTitle: 'Chats',
          }}
        />
      </Stack>
      <ChatNotifier />
    </View>
  );
}

export default function RootLayout(): React.ReactElement {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: BrandColors[isDark ? 'dark' : 'light'].primary,
      background: BrandColors[isDark ? 'dark' : 'light'].background,
      card: BrandColors[isDark ? 'dark' : 'light'].card,
      text: BrandColors[isDark ? 'dark' : 'light'].foreground,
      border: BrandColors[isDark ? 'dark' : 'light'].border,
    },
  };

  return (
    <SafeAreaProvider>
      <ThemeProvider value={navTheme}>
        <AuthProvider>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
