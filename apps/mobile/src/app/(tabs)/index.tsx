import { Ionicons } from '@expo/vector-icons';
import type { PostSummary, TripSummary } from '@travel-companion/contracts';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/ui/button';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { postsApi, tripsApi } from '@/lib/api';
import {
  getDestinationImage,
  getUserDisplayName,
} from '@/lib/destination-photos';

const TRENDING = [
  {
    destination: 'Rome, Italy',
    days: 3,
    highlights: 'Colosseum, Vatican & Trastevere',
    interests: 'Colosseum, Vatican, Local Cuisine, History',
  },
  {
    destination: 'Kyoto, Japan',
    days: 4,
    highlights: 'Fushimi Inari, temples & tea houses',
    interests: 'Temples, Nature, Japanese Cuisine, Culture',
  },
  {
    destination: 'Paris, France',
    days: 3,
    highlights: 'Eiffel Tower, Louvre & Seine',
    interests: 'Eiffel Tower, Art Museums, Cafes & Bistros',
  },
  {
    destination: 'Amalfi Coast, Italy',
    days: 5,
    highlights: 'Positano cliffs & island boat trip',
    interests: 'Coastal Views, Italian Cuisine, Relaxation',
  },
];

export default function DashboardScreen(): React.ReactElement {
  const palette = usePalette();
  const router = useRouter();
  const { user } = useAuth();

  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (!user) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    try {
      const [tripsRes, postsRes] = await Promise.all([
        tripsApi.list(),
        postsApi.listMine(),
      ]);
      setTrips(tripsRes);
      setPosts(postsRes);
    } catch {
      // Keep prior state silently on transient failures
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      void loadData(false);
    }, [loadData]),
  );

  const displayName = getUserDisplayName(user);
  const totalDays = trips.reduce((acc, t) => acc + (t.dayCount || 0), 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadData(true)}
          tintColor={palette.primary}
        />
      }
    >
      {/* Hero Banner */}
      <View
        style={[
          styles.hero,
          { backgroundColor: palette.accent, borderColor: palette.accentBorder },
        ]}
      >
        <View style={styles.heroPill}>
          <Ionicons name="sparkles" size={13} color={palette.primary} />
          <Text style={[styles.heroPillText, { color: palette.primary }]}>
            AI Travel Companion
          </Text>
        </View>
        <Text style={[styles.heroTitle, { color: palette.foreground }]}>
          Welcome back, {displayName}
        </Text>
        <Text style={[styles.heroSub, { color: palette.mutedForeground }]}>
          Build day-by-day itineraries with Gemini or explore traveler guides.
        </Text>
        <View style={styles.heroActions}>
          <Button
            title="Plan a trip"
            icon={
              <Ionicons
                name="add"
                size={18}
                color={palette.primaryForeground}
              />
            }
            onPress={() => router.push('/trips/new')}
          />
          <Button
            title="Discover"
            variant="outline"
            icon={
              <Ionicons
                name="compass-outline"
                size={18}
                color={palette.foreground}
              />
            }
            onPress={() => router.push('/(tabs)/discover')}
          />
        </View>
      </View>

      {/* Stats Row */}
      <View style={styles.statsRow}>
        {[
          { label: 'Trips', value: trips.length, icon: 'map-outline' as const },
          {
            label: 'Days planned',
            value: totalDays,
            icon: 'calendar-outline' as const,
          },
          {
            label: 'Stories',
            value: posts.length,
            icon: 'book-outline' as const,
          },
        ].map((stat) => (
          <View
            key={stat.label}
            style={[
              styles.statCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Ionicons name={stat.icon} size={18} color={palette.primary} />
            <Text style={[styles.statValue, { color: palette.foreground }]}>
              {stat.value}
            </Text>
            <Text style={[styles.statLabel, { color: palette.mutedForeground }]}>
              {stat.label}
            </Text>
          </View>
        ))}
      </View>

      {/* Recent Trips */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.foreground }]}>
            Your recent trips
          </Text>
          <Pressable onPress={() => router.push('/(tabs)/trips')}>
            <Text style={{ color: palette.primary, fontSize: 13, fontWeight: '600' }}>
              See all
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator
            color={palette.primary}
            style={{ marginVertical: 16 }}
          />
        ) : trips.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Ionicons
              name="airplane-outline"
              size={28}
              color={palette.mutedForeground}
            />
            <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
              No trips yet
            </Text>
            <Text
              style={[styles.emptySub, { color: palette.mutedForeground }]}
            >
              Generate your first AI itinerary in seconds.
            </Text>
            <Button
              title="Create first trip"
              size="sm"
              onPress={() => router.push('/trips/new')}
              style={{ marginTop: 8 }}
            />
          </View>
        ) : (
          <View style={styles.tripsStack}>
            {trips.slice(0, 3).map((trip) => (
              <Pressable
                key={trip.id}
                onPress={() => router.push(`/trips/${trip.id}`)}
                style={({ pressed }) => [
                  styles.tripRow,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Image
                  source={{ uri: getDestinationImage(trip.destination, trip.title) }}
                  style={styles.tripThumb}
                  contentFit="cover"
                />
                <View style={styles.tripInfo}>
                  <Text
                    style={[styles.tripTitle, { color: palette.foreground }]}
                    numberOfLines={1}
                  >
                    {trip.title}
                  </Text>
                  <Text
                    style={[styles.tripMeta, { color: palette.mutedForeground }]}
                    numberOfLines={1}
                  >
                    {trip.destination} · {trip.dayCount}{' '}
                    {trip.dayCount === 1 ? 'day' : 'days'}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={palette.mutedForeground}
                />
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {/* Trending Inspiration */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.foreground }]}>
          Trending destinations
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.trendingList}
        >
          {TRENDING.map((item) => (
            <Pressable
              key={item.destination}
              onPress={() =>
                router.push({
                  pathname: '/trips/new',
                  params: {
                    destination: item.destination,
                    days: String(item.days),
                    interests: item.interests,
                  },
                })
              }
              style={({ pressed }) => [
                styles.trendingCard,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.border,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}
            >
              <Image
                source={{ uri: getDestinationImage(item.destination) }}
                style={styles.trendingImage}
                contentFit="cover"
              />
              <View style={styles.trendingBody}>
                <Text
                  style={[styles.trendingTitle, { color: palette.foreground }]}
                  numberOfLines={1}
                >
                  {item.destination}
                </Text>
                <Text
                  style={[
                    styles.trendingSub,
                    { color: palette.mutedForeground },
                  ]}
                  numberOfLines={2}
                >
                  {item.days} days · {item.highlights}
                </Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.lg,
    gap: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  hero: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: 8,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  heroPillText: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  heroSub: {
    fontSize: 14,
    lineHeight: 20,
  },
  heroActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: 6,
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  section: {
    gap: Spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  emptyCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
  },
  tripsStack: {
    gap: Spacing.sm,
  },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.sm,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  tripThumb: {
    width: 60,
    height: 60,
    borderRadius: Radius.md,
  },
  tripInfo: {
    flex: 1,
    gap: 2,
  },
  tripTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  tripMeta: {
    fontSize: 13,
  },
  trendingList: {
    gap: Spacing.md,
    paddingRight: Spacing.md,
  },
  trendingCard: {
    width: 210,
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  trendingImage: {
    width: '100%',
    height: 116,
  },
  trendingBody: {
    padding: Spacing.md,
    gap: 4,
  },
  trendingTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  trendingSub: {
    fontSize: 12,
    lineHeight: 16,
  },
});
