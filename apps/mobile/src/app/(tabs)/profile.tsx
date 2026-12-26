import { Ionicons } from '@expo/vector-icons';
import { updateProfileRequestSchema } from '@travel-companion/contracts';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { usersApi } from '@/lib/api';
import { ApiError } from '@/lib/api-client';
import { getApiBaseUrl } from '@/lib/config';
import {
  getUserDisplayName,
  getUserInitials,
} from '@/lib/destination-photos';

export default function ProfileScreen(): React.ReactElement {
  const palette = usePalette();
  const router = useRouter();
  const { user, refreshUser, signOut } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [homeLocation, setHomeLocation] = useState(user?.homeLocation ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [image, setImage] = useState(user?.image ?? '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setName(user?.name ?? '');
    setHomeLocation(user?.homeLocation ?? '');
    setBio(user?.bio ?? '');
    setImage(user?.image ?? '');
  }, [user]);

  if (!user) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <Ionicons
          name="person-circle-outline"
          size={64}
          color={palette.mutedForeground}
        />
        <Text style={[styles.name, { color: palette.foreground }]}>
          Not signed in
        </Text>
        <Text
          style={{
            color: palette.mutedForeground,
            textAlign: 'center',
            fontSize: 14,
          }}
        >
          Sign in to manage your profile and trips.
        </Text>
        <Button
          title="Sign in"
          onPress={() => router.replace('/(auth)/sign-in')}
          style={{ marginTop: 8 }}
        />
      </View>
    );
  }

  async function handleSave() {
    setMessage(null);
    const parsed = updateProfileRequestSchema.safeParse({
      name: name.trim() || null,
      homeLocation: homeLocation.trim() || null,
      bio: bio.trim() || null,
      image: image.trim() || null,
    });

    if (!parsed.success) {
      setMessage({
        type: 'error',
        text: parsed.error.issues[0]?.message ?? 'Invalid profile values.',
      });
      return;
    }

    setSaving(true);
    try {
      await usersApi.updateMe(parsed.data);
      await refreshUser();
      setMessage({ type: 'success', text: 'Profile updated.' });
    } catch (err) {
      setMessage({
        type: 'error',
        text:
          err instanceof ApiError ? err.message : 'Unable to save changes.',
      });
    } finally {
      setSaving(false);
    }
  }

  function confirmSignOut() {
    if (Platform.OS === 'web') {
      void signOut().then(() => router.replace('/(auth)/sign-in'));
      return;
    }
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          void signOut().then(() => router.replace('/(auth)/sign-in'));
        },
      },
    ]);
  }

  const displayName = getUserDisplayName(user);
  const initials = getUserInitials(user);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: palette.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.headerCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: palette.accent,
                borderColor: palette.accentBorder,
              },
            ]}
          >
            {user.image ? (
              <Image
                source={{ uri: user.image }}
                style={styles.avatarImage}
                contentFit="cover"
              />
            ) : (
              <Text style={[styles.initials, { color: palette.primary }]}>
                {initials}
              </Text>
            )}
          </View>
          <Text style={[styles.name, { color: palette.foreground }]}>
            {displayName}
          </Text>
          <Text style={{ color: palette.mutedForeground, fontSize: 13 }}>
            {user.email}
          </Text>
        </View>

        <View
          style={[
            styles.formCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: palette.foreground }]}>
            Edit profile
          </Text>

          {message ? (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor:
                    message.type === 'success'
                      ? palette.accent
                      : palette.dangerBg,
                },
              ]}
            >
              <Text
                style={{
                  color:
                    message.type === 'success'
                      ? palette.primary
                      : palette.danger,
                  fontSize: 13,
                  fontWeight: '600',
                }}
              >
                {message.text}
              </Text>
            </View>
          ) : null}

          <TextField
            label="Display name"
            value={name}
            onChangeText={setName}
            placeholder="Your name"
          />
          <TextField
            label="Home location"
            value={homeLocation}
            onChangeText={setHomeLocation}
            placeholder="e.g. Lisbon, Portugal"
          />
          <TextField
            label="Avatar URL"
            value={image}
            onChangeText={setImage}
            autoCapitalize="none"
            keyboardType="url"
            placeholder="https://..."
          />
          <TextField
            label="Bio"
            value={bio}
            onChangeText={setBio}
            multiline
            maxLength={500}
            placeholder="Tell fellow travelers about yourself"
          />

          <Button
            title="Save changes"
            fullWidth
            loading={saving}
            onPress={handleSave}
          />
        </View>

        <View
          style={[
            styles.metaCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.metaLabel, { color: palette.mutedForeground }]}>
            Connected API
          </Text>
          <Text style={[styles.metaValue, { color: palette.foreground }]}>
            {getApiBaseUrl()}
          </Text>
        </View>

        <Button
          title="Sign out"
          variant="outline"
          fullWidth
          icon={
            <Ionicons
              name="log-out-outline"
              size={18}
              color={palette.danger}
            />
          }
          onPress={confirmSignOut}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  content: {
    padding: Spacing.lg,
    gap: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  headerCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 6,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 4,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontSize: 24,
    fontWeight: '800',
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
  },
  formCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  banner: {
    padding: Spacing.md,
    borderRadius: Radius.md,
  },
  metaCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 2,
  },
  metaLabel: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  metaValue: {
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});
