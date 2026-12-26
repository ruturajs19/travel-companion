import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';

export default function OAuthCallbackScreen(): React.ReactElement {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { completeOAuthCode } = useAuth();
  const router = useRouter();
  const palette = usePalette();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!code || typeof code !== 'string') {
        if (active) setError('Missing OAuth exchange code.');
        return;
      }
      try {
        await completeOAuthCode(code);
        if (active) router.replace('/(tabs)');
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Could not complete Google sign-in.',
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [code, completeOAuthCode, router]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: palette.background }]}
    >
      {error ? (
        <View style={styles.content}>
          <Text style={[styles.title, { color: palette.foreground }]}>
            Sign-in failed
          </Text>
          <Text style={[styles.subtitle, { color: palette.mutedForeground }]}>
            {error}
          </Text>
          <Button
            title="Back to sign in"
            onPress={() => router.replace('/(auth)/sign-in')}
          />
        </View>
      ) : (
        <View style={styles.content}>
          <ActivityIndicator size="large" color={palette.primary} />
          <Text style={[styles.subtitle, { color: palette.mutedForeground }]}>
            Completing sign-in...
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  content: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
});
