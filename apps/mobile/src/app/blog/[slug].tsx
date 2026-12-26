import { Ionicons } from '@expo/vector-icons';
import type { LikeStatus, Post, Trip } from '@travel-companion/contracts';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/ui/button';
import { MarkdownView } from '@/components/ui/markdown-view';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { discoveryApi, tripsApi } from '@/lib/api';
import { getDestinationImage } from '@/lib/destination-photos';

export default function BlogDetailScreen(): React.ReactElement {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const palette = usePalette();
  const router = useRouter();
  const { user } = useAuth();

  const [post, setPost] = useState<Post | null>(null);
  const [linkedTrip, setLinkedTrip] = useState<Trip | null>(null);
  const [likeState, setLikeState] = useState<LikeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!slug) return;
      try {
        const fetched = await discoveryApi.getPostBySlug(slug);
        if (!active) return;
        setPost(fetched);

        if (user) {
          const [likes, trip] = await Promise.all([
            discoveryApi.getLikeStatus(fetched.id).catch(() => null),
            fetched.linkedTripId
              ? tripsApi.get(fetched.linkedTripId).catch(() => null)
              : Promise.resolve(null),
          ]);
          if (active) {
            setLikeState(likes);
            setLinkedTrip(trip);
          }
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load this story.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug, user]);

  async function handleToggleLike() {
    if (!post || !user) {
      router.push('/(auth)/sign-in');
      return;
    }
    try {
      const next = await discoveryApi.toggleLike(post.id);
      setLikeState(next);
    } catch {
      // ignore transient error
    }
  }

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  if (error || !post) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <Ionicons
          name="document-text-outline"
          size={40}
          color={palette.mutedForeground}
        />
        <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
          Story not found
        </Text>
        <Text style={[styles.emptySub, { color: palette.mutedForeground }]}>
          {error ?? 'This story may have been unpublished.'}
        </Text>
      </View>
    );
  }

  const publishedDate = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
    >
      <Image
        source={{
          uri:
            post.coverImage ??
            getDestinationImage(post.title, ...post.tags),
        }}
        style={styles.cover}
        contentFit="cover"
      />

      <Text style={[styles.title, { color: palette.foreground }]}>
        {post.title}
      </Text>

      <View style={styles.metaRow}>
        <Text style={[styles.metaText, { color: palette.mutedForeground }]}>
          By {post.authorName ?? 'Traveler'}
          {publishedDate ? ` · ${publishedDate}` : ''}
          {` · ${post.readingTimeMinutes} min read`}
        </Text>
      </View>

      {post.tags.length > 0 ? (
        <View style={styles.tagsRow}>
          {post.tags.map((tag) => (
            <View
              key={tag}
              style={[styles.tagPill, { backgroundColor: palette.muted }]}
            >
              <Text
                style={{ fontSize: 12, color: palette.mutedForeground }}
              >
                #{tag}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <Pressable
        onPress={() => void handleToggleLike()}
        style={[
          styles.likeBtn,
          {
            backgroundColor: likeState?.liked ? palette.accent : palette.card,
            borderColor: likeState?.liked ? palette.primary : palette.border,
          },
        ]}
      >
        <Ionicons
          name={likeState?.liked ? 'heart' : 'heart-outline'}
          size={18}
          color={likeState?.liked ? palette.primary : palette.foreground}
        />
        <Text
          style={{
            fontSize: 14,
            fontWeight: '600',
            color: likeState?.liked ? palette.primary : palette.foreground,
          }}
        >
          {likeState ? likeState.count : 'Like'}
        </Text>
      </Pressable>

      <View style={styles.markdownWrap}>
        <MarkdownView content={post.contentJson.markdown} />
      </View>

      {linkedTrip ? (
        <View
          style={[
            styles.linkedTripCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.linkedHeader}>
            <Ionicons name="map" size={18} color={palette.primary} />
            <Text style={[styles.linkedTitle, { color: palette.foreground }]}>
              Linked itinerary: {linkedTrip.destination}
            </Text>
          </View>
          <Text style={{ fontSize: 13, color: palette.mutedForeground }}>
            {linkedTrip.title} · {linkedTrip.days.length}{' '}
            {linkedTrip.days.length === 1 ? 'day' : 'days'}
          </Text>
          <Button
            title="View & remix itinerary"
            variant="outline"
            size="sm"
            onPress={() => router.push(`/trips/${linkedTrip.id}`)}
            style={{ marginTop: 8 }}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: 8,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptySub: { fontSize: 13, textAlign: 'center' },
  content: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  cover: {
    width: '100%',
    height: 210,
    borderRadius: Radius.xl,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 32,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontSize: 13,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  likeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  markdownWrap: {
    marginTop: Spacing.sm,
  },
  linkedTripCard: {
    marginTop: Spacing.lg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: 6,
  },
  linkedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  linkedTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
});
