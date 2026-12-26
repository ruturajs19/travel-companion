import { Ionicons } from '@expo/vector-icons';
import type { PostSummary } from '@travel-companion/contracts';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button } from '@/components/ui/button';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { discoveryApi } from '@/lib/api';
import { getDestinationImage } from '@/lib/destination-photos';

const POPULAR_TAGS = [
  { label: 'All', tag: undefined },
  { label: 'Beaches', tag: 'beaches' },
  { label: 'Food', tag: 'food' },
  { label: 'Culture', tag: 'culture' },
  { label: 'Nature', tag: 'nature' },
  { label: 'Solo', tag: 'solo' },
  { label: 'Cafes', tag: 'cafes' },
];

export default function DiscoverScreen(): React.ReactElement {
  const palette = usePalette();
  const router = useRouter();

  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | undefined>(undefined);
  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = useCallback(
    async (opts: { q?: string; tag?: string; isRefresh?: boolean }) => {
      setError(null);
      if (opts.isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        if (opts.q?.trim()) {
          const results = await discoveryApi.search(opts.q.trim());
          setPosts(results);
        } else {
          const feed = await discoveryApi.feed({ tag: opts.tag, pageSize: 20 });
          setPosts(feed.items);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load community stories.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadFeed({ q: activeQuery, tag: selectedTag });
  }, [activeQuery, selectedTag, loadFeed]);

  function handleSearch() {
    setActiveQuery(queryInput.trim());
  }

  function handleClearSearch() {
    setQueryInput('');
    setActiveQuery('');
  }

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
              value={queryInput}
              onChangeText={setQueryInput}
              onSubmitEditing={handleSearch}
              returnKeyType="search"
              placeholder="Search by meaning, e.g. quiet coastal trip"
              placeholderTextColor={palette.mutedForeground}
              style={[styles.searchInput, { color: palette.foreground }]}
            />
            {queryInput ? (
              <Pressable onPress={handleClearSearch}>
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={palette.mutedForeground}
                />
              </Pressable>
            ) : null}
          </View>
          <Button title="Go" onPress={handleSearch} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {POPULAR_TAGS.map((item) => {
            const active = !activeQuery && selectedTag === item.tag;
            return (
              <Pressable
                key={item.label}
                onPress={() => {
                  setQueryInput('');
                  setActiveQuery('');
                  setSelectedTag(item.tag);
                }}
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
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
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
            Couldn&apos;t load stories
          </Text>
          <Text style={[styles.emptySub, { color: palette.mutedForeground }]}>
            {error}
          </Text>
          <Button
            title="Retry"
            variant="outline"
            onPress={() =>
              void loadFeed({
                q: activeQuery,
                tag: selectedTag,
                isRefresh: true,
              })
            }
            style={{ marginTop: 8 }}
          />
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() =>
                void loadFeed({
                  q: activeQuery,
                  tag: selectedTag,
                  isRefresh: true,
                })
              }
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
                name="compass-outline"
                size={32}
                color={palette.primary}
              />
              <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
                No stories found
              </Text>
              <Text
                style={[styles.emptySub, { color: palette.mutedForeground }]}
              >
                {activeQuery
                  ? 'Try another semantic query or browse all stories.'
                  : 'Check back soon for community travel stories.'}
              </Text>
              {activeQuery || selectedTag ? (
                <Button
                  title="Show all"
                  variant="outline"
                  size="sm"
                  onPress={() => {
                    handleClearSearch();
                    setSelectedTag(undefined);
                  }}
                  style={{ marginTop: 8 }}
                />
              ) : null}
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push(`/blog/${item.slug}`)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.border,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              <Image
                source={{
                  uri:
                    item.coverImage ??
                    getDestinationImage(item.title, ...item.tags),
                }}
                style={styles.cover}
                contentFit="cover"
              />
              <View style={styles.cardBody}>
                <Text
                  style={[styles.cardTitle, { color: palette.foreground }]}
                  numberOfLines={2}
                >
                  {item.title}
                </Text>
                {item.excerpt ? (
                  <Text
                    style={[styles.excerpt, { color: palette.mutedForeground }]}
                    numberOfLines={2}
                  >
                    {item.excerpt}
                  </Text>
                ) : null}
                <View style={styles.metaRow}>
                  <Text
                    style={[styles.metaText, { color: palette.mutedForeground }]}
                  >
                    {item.authorName ?? 'Traveler'} · {item.readingTimeMinutes}{' '}
                    min read
                  </Text>
                  {item.tags.length > 0 ? (
                    <View
                      style={[
                        styles.tagPill,
                        { backgroundColor: palette.accent },
                      ]}
                    >
                      <Text
                        style={[styles.tagText, { color: palette.primary }]}
                      >
                        #{item.tags[0]}
                      </Text>
                    </View>
                  ) : null}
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
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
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
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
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
  cover: {
    width: '100%',
    height: 164,
  },
  cardBody: {
    padding: Spacing.md,
    gap: 6,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  excerpt: {
    fontSize: 13,
    lineHeight: 19,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  metaText: {
    fontSize: 12,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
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
  },
});
