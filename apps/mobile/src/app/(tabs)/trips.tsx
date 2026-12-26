import { Ionicons } from '@expo/vector-icons';
import type { TripSummary } from '@travel-companion/contracts';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button } from '@/components/ui/button';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { tripsApi } from '@/lib/api';
import { getDestinationImage } from '@/lib/destination-photos';

type DurationFilter = 'all' | 'short' | 'long';

export default function TripsScreen(): React.ReactElement {
  const palette = usePalette();
  const router = useRouter();

  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [duration, setDuration] = useState<DurationFilter>('all');

  const fetchTrips = useCallback(async (isRefresh = false) => {
    setError(null);
    if (isRefresh) setRefreshing(true);
    try {
      const data = await tripsApi.list();
      setTrips(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load your trips.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void fetchTrips(false);
    }, [fetchTrips]),
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trips.filter((trip) => {
      const matchText =
        !q ||
        trip.title.toLowerCase().includes(q) ||
        trip.destination.toLowerCase().includes(q);
      if (!matchText) return false;
      if (duration === 'short') return trip.dayCount <= 3;
      if (duration === 'long') return trip.dayCount >= 4;
      return true;
    });
  }, [trips, search, duration]);

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <View style={styles.headerBlock}>
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Ionicons
              name="search"
              size={18}
              color={palette.mutedForeground}
            />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search trips..."
              placeholderTextColor={palette.mutedForeground}
              style={[styles.searchInput, { color: palette.foreground }]}
            />
            {search ? (
              <Pressable onPress={() => setSearch('')}>
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={palette.mutedForeground}
                />
              </Pressable>
            ) : null}
          </View>
          <Button
            title="New"
            icon={
              <Ionicons
                name="add"
                size={18}
                color={palette.primaryForeground}
              />
            }
            onPress={() => router.push('/trips/new')}
          />
        </View>

        <View style={styles.chipsRow}>
          {(
            [
              { key: 'all', label: `All (${trips.length})` },
              { key: 'short', label: '1–3 days' },
              { key: 'long', label: '4+ days' },
            ] as const
          ).map((chip) => {
            const active = duration === chip.key;
            return (
              <Pressable
                key={chip.key}
                onPress={() => setDuration(chip.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? palette.primary : palette.muted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: active
                        ? palette.primaryForeground
                        : palette.mutedForeground,
                    },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Ionicons
            name="cloud-offline-outline"
            size={36}
            color={palette.mutedForeground}
          />
          <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
            Couldn&apos;t load trips
          </Text>
          <Text style={[styles.emptySub, { color: palette.mutedForeground }]}>
            {error}
          </Text>
          <Button
            title="Try again"
            variant="outline"
            onPress={() => void fetchTrips(true)}
            style={{ marginTop: 8 }}
          />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void fetchTrips(true)}
              tintColor={palette.primary}
            />
          }
          ListEmptyComponent={
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons
                name="map-outline"
                size={32}
                color={palette.primary}
              />
              <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
                {trips.length === 0 ? 'No trips planned yet' : 'No matches'}
              </Text>
              <Text
                style={[styles.emptySub, { color: palette.mutedForeground }]}
              >
                {trips.length === 0
                  ? 'Tap "New" to generate an AI itinerary for your next getaway.'
                  : 'Try clearing your search or duration filter.'}
              </Text>
              {trips.length === 0 ? (
                <Button
                  title="Plan a trip"
                  onPress={() => router.push('/trips/new')}
                  style={{ marginTop: 8 }}
                />
              ) : (
                <Button
                  title="Reset filters"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    setSearch('');
                    setDuration('all');
                  }}
                  style={{ marginTop: 8 }}
                />
              )}
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push(`/trips/${item.id}`)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.border,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              <View style={styles.imageWrap}>
                <Image
                  source={{
                    uri: getDestinationImage(item.destination, item.title),
                  }}
                  style={styles.cardImage}
                  contentFit="cover"
                />
                <View style={styles.destPill}>
                  <Ionicons name="location" size={12} color="#FFFFFF" />
                  <Text style={styles.destPillText}>{item.destination}</Text>
                </View>
              </View>
              <View style={styles.cardBody}>
                <Text
                  style={[styles.cardTitle, { color: palette.foreground }]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                <View style={styles.cardFooter}>
                  <View style={styles.metaItem}>
                    <Ionicons
                      name="calendar-outline"
                      size={14}
                      color={palette.primary}
                    />
                    <Text
                      style={[
                        styles.metaText,
                        { color: palette.mutedForeground },
                      ]}
                    >
                      {item.dayCount} {item.dayCount === 1 ? 'day' : 'days'}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: palette.primary,
                      fontSize: 13,
                      fontWeight: '600',
                    }}
                  >
                    Open itinerary →
                  </Text>
                </View>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerBlock: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  list: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  imageWrap: {
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: 150,
  },
  destPill: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  destPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  cardBody: {
    padding: Spacing.md,
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontSize: 13,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: 8,
  },
  emptyCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
});
