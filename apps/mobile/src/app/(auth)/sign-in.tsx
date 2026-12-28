import { Ionicons } from '@expo/vector-icons';
import { loginRequestSchema } from '@travel-companion/contracts';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { ApiError } from '@/lib/api-client';

export default function SignInScreen(): React.ReactElement {
  const palette = usePalette();
  const router = useRouter();
  const { signIn, signInWithGoogle } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleSubmit() {
    setError(null);
    const parsed = loginRequestSchema.safeParse({
      email: email.trim(),
      password,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid credentials.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(parsed.data);
      router.replace('/(tabs)');
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Unable to sign in. Check your connection and API URL.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (res.error) {
        setError(res.error);
      } else if (!res.cancelled) {
        router.replace('/(tabs)');
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandBlock}>
            <View
              style={[
                styles.logoBadge,
                { backgroundColor: palette.accent, borderColor: palette.accentBorder },
              ]}
            >
              <Ionicons name="compass" size={30} color={palette.primary} />
            </View>
            <Text style={[styles.title, { color: palette.foreground }]}>
              Welcome back
            </Text>
            <Text style={[styles.subtitle, { color: palette.mutedForeground }]}>
              Sign in to plan AI-powered trips and explore community stories.
            </Text>
          </View>

          <View style={styles.form}>
            {error ? (
              <View
                style={[styles.errorBox, { backgroundColor: palette.dangerBg }]}
              >
                <Ionicons
                  name="alert-circle"
                  size={18}
                  color={palette.danger}
                />
                <Text style={[styles.errorText, { color: palette.danger }]}>
                  {error}
                </Text>
              </View>
            ) : null}

            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder="you@example.com"
              textContentType="emailAddress"
            />

            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Your password"
              textContentType="password"
            />

            <Button
              title="Sign in"
              size="lg"
              fullWidth
              loading={submitting}
              onPress={handleSubmit}
              style={{ marginTop: 4 }}
            />

            <View style={styles.dividerRow}>
              <View
                style={[styles.divider, { backgroundColor: palette.border }]}
              />
              <Text
                style={[styles.dividerText, { color: palette.mutedForeground }]}
              >
                or
              </Text>
              <View
                style={[styles.divider, { backgroundColor: palette.border }]}
              />
            </View>

            <Button
              title="Continue with Google"
              variant="outline"
              size="lg"
              fullWidth
              loading={googleLoading}
              onPress={handleGoogle}
              icon={
                <Ionicons
                  name="logo-google"
                  size={18}
                  color={palette.foreground}
                />
              }
            />
          </View>

          <View style={styles.footer}>
            <Text style={{ color: palette.mutedForeground, fontSize: 14 }}>
              New to Travel Companion?{' '}
            </Text>
            <Link href="/(auth)/sign-up" asChild>
              <Pressable>
                <Text
                  style={{
                    color: palette.primary,
                    fontSize: 14,
                    fontWeight: '600',
                  }}
                >
                  Create account
                </Text>
              </Pressable>
            </Link>
          </View>

          <Pressable
            onPress={() => router.replace('/(tabs)/discover')}
            style={styles.browseLink}
          >
            <Text style={{ color: palette.mutedForeground, fontSize: 13 }}>
              Browse stories without signing in
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxl,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  logoBadge: {
    width: 60,
    height: 60,
    borderRadius: Radius.xl,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
    maxWidth: 300,
  },
  form: {
    gap: Spacing.md,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 4,
  },
  divider: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 12,
    fontWeight: '500',
    textTransform: 'uppercase',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.xl,
  },
  browseLink: {
    alignSelf: 'center',
    marginTop: Spacing.md,
    paddingVertical: 6,
  },
});
