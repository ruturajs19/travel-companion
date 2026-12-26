import { Ionicons } from '@expo/vector-icons';
import {
  type BudgetLevel,
  generateItineraryRequestSchema,
} from '@travel-companion/contracts';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { tripsApi } from '@/lib/api';
import { ApiError } from '@/lib/api-client';

const SUGGESTED_INTERESTS = [
  'Top Sights',
  'Hotels & Stays',
  'Local Cuisine',
  'Cafes & Bistros',
  'Culture & History',
  'Nature & Parks',
];

const BUDGET_OPTIONS: Array<{ value: BudgetLevel; label: string }> = [
  { value: 'LOW', label: 'Budget' },
  { value: 'MEDIUM', label: 'Moderate' },
  { value: 'HIGH', label: 'Luxury' },
];

export default function NewTripScreen(): React.ReactElement {
  const palette = usePalette();
  const router = useRouter();
  const params = useLocalSearchParams<{
    destination?: string;
    days?: string;
    interests?: string;
  }>();

  const [destination, setDestination] = useState(params.destination ?? '');
  const [days, setDays] = useState(params.days ?? '3');
  const [budgetLevel, setBudgetLevel] = useState<BudgetLevel>('MEDIUM');
  const [interests, setInterests] = useState(params.interests ?? '');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedTags = interests
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  function toggleTag(tag: string) {
    const next = selectedTags.includes(tag)
      ? selectedTags.filter((t) => t !== tag)
      : [...selectedTags, tag];
    setInterests(next.join(', '));
  }

  async function handleGenerate() {
    setError(null);
    const parsedDays = parseInt(days, 10);
    const parsed = generateItineraryRequestSchema.safeParse({
      destination: destination.trim(),
      durationDays: Number.isNaN(parsedDays) ? 0 : parsedDays,
      budgetLevel,
      interests: selectedTags,
      notes: notes.trim() || undefined,
    });

    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? 'Please check your trip details.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const trip = await tripsApi.generate(parsed.data);
      router.replace(`/trips/${trip.id}`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to generate itinerary. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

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
            styles.infoBanner,
            {
              backgroundColor: palette.accent,
              borderColor: palette.accentBorder,
            },
          ]}
        >
          <Ionicons name="sparkles" size={18} color={palette.primary} />
          <Text style={[styles.infoText, { color: palette.foreground }]}>
            Tell us where you&apos;re going and Gemini will craft a day-by-day
            itinerary with sights, stays, and dining.
          </Text>
        </View>

        {error ? (
          <View
            style={[styles.errorBox, { backgroundColor: palette.dangerBg }]}
          >
            <Ionicons name="alert-circle" size={18} color={palette.danger} />
            <Text style={[styles.errorText, { color: palette.danger }]}>
              {error}
            </Text>
          </View>
        ) : null}

        <TextField
          label="Destination"
          value={destination}
          onChangeText={setDestination}
          placeholder="e.g. Kyoto, Japan or Rome, Italy"
        />

        <TextField
          label="Duration (days)"
          value={days}
          onChangeText={(val) => setDays(val.replace(/[^0-9]/g, ''))}
          keyboardType="number-pad"
          placeholder="3"
          hint="Between 1 and 30 days"
        />

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: palette.foreground }]}>
            Budget level
          </Text>
          <View style={styles.segmented}>
            {BUDGET_OPTIONS.map((opt) => {
              const active = budgetLevel === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setBudgetLevel(opt.value)}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? palette.primary : palette.card,
                      borderColor: active ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '600',
                      color: active
                        ? palette.primaryForeground
                        : palette.foreground,
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <TextField
            label="Interests"
            value={interests}
            onChangeText={setInterests}
            placeholder="Temples, ramen, hidden cafes"
            hint="Comma-separated, or tap suggestions below"
          />
          <View style={styles.chipsWrap}>
            {SUGGESTED_INTERESTS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <Pressable
                  key={tag}
                  onPress={() => toggleTag(tag)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? palette.accent : palette.muted,
                      borderColor: active ? palette.primary : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: active
                        ? palette.primary
                        : palette.mutedForeground,
                    }}
                  >
                    {active ? `✓ ${tag}` : `+ ${tag}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <TextField
          label="Extra notes (optional)"
          value={notes}
          onChangeText={setNotes}
          multiline
          maxLength={500}
          placeholder="Traveling with family, vegetarian food, relaxed pace..."
        />

        <Button
          title={submitting ? 'Generating itinerary...' : 'Generate with AI'}
          size="lg"
          fullWidth
          loading={submitting}
          onPress={handleGenerate}
          icon={
            <Ionicons
              name="sparkles"
              size={18}
              color={palette.primaryForeground}
            />
          }
          style={{ marginTop: 4 }}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.lg,
    gap: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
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
  fieldGroup: {
    gap: Spacing.sm,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  segmented: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  segmentBtn: {
    flex: 1,
    height: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
});
