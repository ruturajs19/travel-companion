import { Ionicons } from '@expo/vector-icons';
import type {
  Activity,
  TimeSlot,
  Trip,
} from '@travel-companion/contracts';
import { Image } from 'expo-image';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { chatApi, tripsApi } from '@/lib/api';
import { getDestinationImage } from '@/lib/destination-photos';

const TIME_SLOTS: TimeSlot[] = ['MORNING', 'AFTERNOON', 'EVENING'];

const SLOT_LABELS: Record<TimeSlot, string> = {
  MORNING: 'Morning',
  AFTERNOON: 'Afternoon',
  EVENING: 'Evening',
};

interface ActivityModalState {
  visible: boolean;
  dayId: string;
  editing?: Activity;
}

interface RefineModalState {
  visible: boolean;
  dayId: string;
  dayNumber: number;
}

export default function TripDetailScreen(): React.ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const palette = usePalette();
  const { user } = useAuth();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mutating, setMutating] = useState(false);

  const [activityModal, setActivityModal] = useState<ActivityModalState>({
    visible: false,
    dayId: '',
  });
  const [actTitle, setActTitle] = useState('');
  const [actLocation, setActLocation] = useState('');
  const [actSlot, setActSlot] = useState<TimeSlot>('MORNING');
  const [actNotes, setActNotes] = useState('');
  const [actCost, setActCost] = useState('');

  const [refineModal, setRefineModal] = useState<RefineModalState>({
    visible: false,
    dayId: '',
    dayNumber: 1,
  });
  const [refineInstruction, setRefineInstruction] = useState('');

  const loadTrip = useCallback(
    async (isRefresh = false) => {
      if (!id) return;
      setError(null);
      if (isRefresh) setRefreshing(true);
      try {
        const data = await tripsApi.get(id);
        setTrip(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to load this trip.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void loadTrip(false);
  }, [loadTrip]);

  const isOwner = Boolean(trip && user && trip.ownerId === user.id);

  function openAddActivity(dayId: string) {
    setActTitle('');
    setActLocation('');
    setActSlot('MORNING');
    setActNotes('');
    setActCost('');
    setActivityModal({ visible: true, dayId });
  }

  function openEditActivity(dayId: string, activity: Activity) {
    setActTitle(activity.title);
    setActLocation(activity.locationName ?? '');
    setActSlot(activity.timeSlot ?? 'MORNING');
    setActNotes(activity.notes ?? '');
    setActCost(
      activity.estimatedCost != null ? String(activity.estimatedCost) : '',
    );
    setActivityModal({ visible: true, dayId, editing: activity });
  }

  async function saveActivity() {
    if (!actTitle.trim()) {
      Alert.alert('Missing title', 'Please enter an activity title.');
      return;
    }
    const costNum = actCost.trim() ? parseInt(actCost.trim(), 10) : null;
    const payload = {
      title: actTitle.trim(),
      locationName: actLocation.trim() || null,
      timeSlot: actSlot,
      notes: actNotes.trim() || null,
      estimatedCost:
        costNum !== null && !Number.isNaN(costNum) && costNum >= 0
          ? costNum
          : null,
    };

    setMutating(true);
    try {
      if (activityModal.editing) {
        await tripsApi.updateActivity(activityModal.editing.id, payload);
      } else {
        await tripsApi.addActivity(activityModal.dayId, payload);
      }
      setActivityModal({ visible: false, dayId: '' });
      await loadTrip(false);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to save activity.',
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleDeleteActivity(activityId: string) {
    setMutating(true);
    try {
      await tripsApi.deleteActivity(activityId);
      await loadTrip(false);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to delete activity.',
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleAddDay() {
    if (!trip) return;
    setMutating(true);
    try {
      await tripsApi.addDay(trip.id, { summary: 'New day to explore' });
      await loadTrip(false);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to add day.',
      );
    } finally {
      setMutating(false);
    }
  }

  function confirmDeleteDay(dayId: string, dayNumber: number) {
    Alert.alert(
      `Delete Day ${dayNumber}?`,
      'All activities in this day will be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setMutating(true);
            try {
              await tripsApi.deleteDay(dayId);
              await loadTrip(false);
            } catch (err) {
              Alert.alert(
                'Error',
                err instanceof Error ? err.message : 'Unable to delete day.',
              );
            } finally {
              setMutating(false);
            }
          },
        },
      ],
    );
  }

  async function handleRefineDay() {
    if (!refineInstruction.trim()) return;
    setMutating(true);
    try {
      await tripsApi.refineDay(refineModal.dayId, refineInstruction.trim());
      setRefineModal({ visible: false, dayId: '', dayNumber: 1 });
      setRefineInstruction('');
      await loadTrip(false);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to refine day.',
      );
    } finally {
      setMutating(false);
    }
  }

  function confirmDeleteTrip() {
    if (!trip) return;
    if (Platform.OS === 'web') {
      void tripsApi.remove(trip.id).then(() => router.replace('/(tabs)/trips'));
      return;
    }
    Alert.alert(
      'Delete trip?',
      'This will permanently remove this itinerary.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await tripsApi.remove(trip.id);
              router.replace('/(tabs)/trips');
            } catch (err) {
              Alert.alert(
                'Error',
                err instanceof Error ? err.message : 'Unable to delete trip.',
              );
            }
          },
        },
      ],
    );
  }

  async function handleOpenTripChat() {
    if (!trip) return;
    setMutating(true);
    try {
      const conv = await chatApi.openTrip(trip.id);
      router.push(`/chat/${conv.id}` as Href);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to open trip chat.',
      );
    } finally {
      setMutating(false);
    }
  }

  async function handleRemix() {
    if (!trip) return;
    setMutating(true);
    try {
      const remixed = await tripsApi.remix(trip.id);
      router.replace(`/trips/${remixed.id}`);
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Unable to remix trip.',
      );
    } finally {
      setMutating(false);
    }
  }

  function slotColors(slot: TimeSlot | null) {
    if (slot === 'AFTERNOON') {
      return { bg: palette.infoBg, text: palette.info };
    }
    if (slot === 'EVENING') {
      return { bg: palette.eveningBg, text: palette.evening };
    }
    return { bg: palette.warningBg, text: palette.warning };
  }

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  if (error || !trip) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <Ionicons
          name="alert-circle-outline"
          size={40}
          color={palette.mutedForeground}
        />
        <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
          Trip not found
        </Text>
        <Text style={[styles.emptySub, { color: palette.mutedForeground }]}>
          {error ?? 'It may have been deleted or is private.'}
        </Text>
        <Button
          title="Back to trips"
          variant="outline"
          onPress={() => router.back()}
          style={{ marginTop: 8 }}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadTrip(true)}
            tintColor={palette.primary}
          />
        }
      >
        {/* Hero */}
        <View style={styles.heroWrap}>
          <Image
            source={{ uri: getDestinationImage(trip.destination, trip.title) }}
            style={styles.heroImage}
            contentFit="cover"
          />
          <View style={styles.heroOverlay}>
            <View style={styles.destChip}>
              <Ionicons name="location" size={12} color="#FFFFFF" />
              <Text style={styles.destChipText}>{trip.destination}</Text>
            </View>
            <Text style={styles.heroTitle}>{trip.title}</Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actionBar}>
          <Button
            title="Trip Chat"
            variant="outline"
            size="sm"
            loading={mutating}
            icon={
              <Ionicons
                name="chatbubbles-outline"
                size={16}
                color={palette.primary}
              />
            }
            onPress={() => void handleOpenTripChat()}
          />
          {isOwner ? (
            <>
              <Button
                title="Add day"
                variant="outline"
                size="sm"
                loading={mutating}
                icon={
                  <Ionicons
                    name="add"
                    size={16}
                    color={palette.foreground}
                  />
                }
                onPress={handleAddDay}
              />
              <Button
                title="Delete trip"
                variant="ghost"
                size="sm"
                icon={
                  <Ionicons
                    name="trash-outline"
                    size={16}
                    color={palette.danger}
                  />
                }
                onPress={confirmDeleteTrip}
              />
            </>
          ) : (
            <Button
              title="Remix to my trips"
              size="sm"
              loading={mutating}
              icon={
                <Ionicons
                  name="git-branch-outline"
                  size={16}
                  color={palette.primaryForeground}
                />
              }
              onPress={handleRemix}
            />
          )}
        </View>

        {/* Days */}
        {trip.days.map((day) => (
          <View
            key={day.id}
            style={[
              styles.dayCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.dayHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.dayTitle, { color: palette.foreground }]}
                >
                  Day {day.dayNumber}
                </Text>
                {day.summary ? (
                  <Text
                    style={[
                      styles.daySummary,
                      { color: palette.mutedForeground },
                    ]}
                  >
                    {day.summary}
                  </Text>
                ) : null}
              </View>
              {isOwner ? (
                <View style={styles.dayActions}>
                  <Pressable
                    onPress={() => {
                      setRefineInstruction('');
                      setRefineModal({
                        visible: true,
                        dayId: day.id,
                        dayNumber: day.dayNumber,
                      });
                    }}
                    style={[
                      styles.iconBtn,
                      {
                        backgroundColor: palette.accent,
                        borderColor: palette.accentBorder,
                      },
                    ]}
                    accessibilityLabel={`Refine day ${day.dayNumber} with AI`}
                  >
                    <Ionicons
                      name="sparkles"
                      size={16}
                      color={palette.primary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDeleteDay(day.id, day.dayNumber)}
                    style={[
                      styles.iconBtn,
                      {
                        backgroundColor: palette.muted,
                        borderColor: palette.border,
                      },
                    ]}
                    accessibilityLabel={`Delete day ${day.dayNumber}`}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={16}
                      color={palette.danger}
                    />
                  </Pressable>
                </View>
              ) : null}
            </View>

            <View style={styles.activitiesList}>
              {day.activities.length === 0 ? (
                <Text
                  style={{
                    color: palette.mutedForeground,
                    fontSize: 13,
                    fontStyle: 'italic',
                  }}
                >
                  No activities scheduled yet.
                </Text>
              ) : (
                day.activities.map((act) => {
                  const badge = slotColors(act.timeSlot);
                  return (
                    <View
                      key={act.id}
                      style={[
                        styles.activityItem,
                        {
                          borderColor: palette.border,
                          backgroundColor: palette.background,
                        },
                      ]}
                    >
                      <View style={styles.activityTop}>
                        <View style={styles.activityBadges}>
                          {act.timeSlot ? (
                            <View
                              style={[
                                styles.slotBadge,
                                { backgroundColor: badge.bg },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.slotBadgeText,
                                  { color: badge.text },
                                ]}
                              >
                                {SLOT_LABELS[act.timeSlot]}
                              </Text>
                            </View>
                          ) : null}
                          {act.estimatedCost != null ? (
                            <View
                              style={[
                                styles.costBadge,
                                { backgroundColor: palette.muted },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '600',
                                  color: palette.mutedForeground,
                                }}
                              >
                                Est. ${act.estimatedCost}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        {isOwner ? (
                          <View style={styles.actEditRow}>
                            <Pressable
                              onPress={() => openEditActivity(day.id, act)}
                              hitSlop={8}
                            >
                              <Ionicons
                                name="pencil"
                                size={15}
                                color={palette.mutedForeground}
                              />
                            </Pressable>
                            <Pressable
                              onPress={() => void handleDeleteActivity(act.id)}
                              hitSlop={8}
                            >
                              <Ionicons
                                name="close-circle-outline"
                                size={17}
                                color={palette.danger}
                              />
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.activityTitle,
                          { color: palette.foreground },
                        ]}
                      >
                        {act.title}
                      </Text>
                      {act.locationName ? (
                        <View style={styles.locationRow}>
                          <Ionicons
                            name="location-outline"
                            size={13}
                            color={palette.primary}
                          />
                          <Text
                            style={[
                              styles.locationText,
                              { color: palette.mutedForeground },
                            ]}
                          >
                            {act.locationName}
                          </Text>
                        </View>
                      ) : null}
                      {act.notes ? (
                        <Text
                          style={[
                            styles.notesText,
                            { color: palette.mutedForeground },
                          ]}
                        >
                          {act.notes}
                        </Text>
                      ) : null}
                    </View>
                  );
                })
              )}

              {isOwner ? (
                <Button
                  title="Add activity"
                  variant="outline"
                  size="sm"
                  icon={
                    <Ionicons
                      name="add"
                      size={16}
                      color={palette.foreground}
                    />
                  }
                  onPress={() => openAddActivity(day.id)}
                />
              ) : null}
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Add / Edit Activity Modal */}
      <Modal
        visible={activityModal.visible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setActivityModal({ visible: false, dayId: '' })}
      >
        <View style={[styles.modalRoot, { backgroundColor: palette.background }]}>
          <View
            style={[styles.modalHeader, { borderBottomColor: palette.border }]}
          >
            <Text style={[styles.modalTitle, { color: palette.foreground }]}>
              {activityModal.editing ? 'Edit activity' : 'New activity'}
            </Text>
            <Pressable
              onPress={() => setActivityModal({ visible: false, dayId: '' })}
            >
              <Ionicons name="close" size={24} color={palette.foreground} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.modalBody}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ gap: 6 }}>
              <Text style={[styles.modalLabel, { color: palette.foreground }]}>
                Time slot
              </Text>
              <View style={styles.slotRow}>
                {TIME_SLOTS.map((slot) => {
                  const active = actSlot === slot;
                  return (
                    <Pressable
                      key={slot}
                      onPress={() => setActSlot(slot)}
                      style={[
                        styles.slotSelect,
                        {
                          backgroundColor: active
                            ? palette.primary
                            : palette.card,
                          borderColor: active
                            ? palette.primary
                            : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: active
                            ? palette.primaryForeground
                            : palette.foreground,
                        }}
                      >
                        {SLOT_LABELS[slot]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <TextField
              label="Title"
              value={actTitle}
              onChangeText={setActTitle}
              placeholder="e.g. Visit Fushimi Inari Shrine"
            />
            <TextField
              label="Location (optional)"
              value={actLocation}
              onChangeText={setActLocation}
              placeholder="e.g. Fushimi Ward, Kyoto"
            />
            <TextField
              label="Estimated cost USD (optional)"
              value={actCost}
              onChangeText={(v) => setActCost(v.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="25"
            />
            <TextField
              label="Notes (optional)"
              value={actNotes}
              onChangeText={setActNotes}
              multiline
              placeholder="Arrive early to beat the crowds..."
            />
            <Button
              title={activityModal.editing ? 'Save changes' : 'Add activity'}
              fullWidth
              size="lg"
              loading={mutating}
              onPress={() => void saveActivity()}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* AI Refine Day Modal */}
      <Modal
        visible={refineModal.visible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() =>
          setRefineModal({ visible: false, dayId: '', dayNumber: 1 })
        }
      >
        <View style={[styles.modalRoot, { backgroundColor: palette.background }]}>
          <View
            style={[styles.modalHeader, { borderBottomColor: palette.border }]}
          >
            <Text style={[styles.modalTitle, { color: palette.foreground }]}>
              Refine Day {refineModal.dayNumber} with AI
            </Text>
            <Pressable
              onPress={() =>
                setRefineModal({ visible: false, dayId: '', dayNumber: 1 })
              }
            >
              <Ionicons name="close" size={24} color={palette.foreground} />
            </Pressable>
          </View>
          <View style={styles.modalBody}>
            <TextField
              label="How should we adjust this day?"
              value={refineInstruction}
              onChangeText={setRefineInstruction}
              multiline
              placeholder="e.g. Make it rainy-day friendly with indoor museums and cozy cafes"
            />
            <Button
              title="Refine day"
              fullWidth
              size="lg"
              loading={mutating}
              icon={
                <Ionicons
                  name="sparkles"
                  size={18}
                  color={palette.primaryForeground}
                />
              }
              onPress={() => void handleRefineDay()}
            />
          </View>
        </View>
      </Modal>
    </View>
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
    gap: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  heroWrap: {
    borderRadius: Radius.xl,
    overflow: 'hidden',
    height: 190,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.42)',
    justifyContent: 'flex-end',
    padding: Spacing.lg,
    gap: 6,
  },
  destChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  destChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  actionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dayCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  dayTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  daySummary: {
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
  dayActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activitiesList: {
    gap: Spacing.sm,
  },
  activityItem: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 4,
  },
  activityTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  activityBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  slotBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  costBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  actEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  activityTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontSize: 12,
  },
  notesText: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  slotRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  slotSelect: {
    flex: 1,
    height: 38,
    borderWidth: 1,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
