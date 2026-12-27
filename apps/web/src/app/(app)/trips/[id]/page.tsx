import { RemixButton } from '@/components/social/remix-button';
import { CollaboratorsPanel } from '@/components/trips/collaborators-panel';
import { DeleteTripButton } from '@/components/trips/delete-trip-button';
import ItineraryEditor from '@/components/trips/itinerary-editor';
import { TripHeroBanner } from '@/components/trips/place-photo';
import { TripSettingsPanel } from '@/components/trips/trip-settings-panel';
import { getCurrentUser } from '@/lib/current-user';
import { getTrip, listCollaborators } from '@/lib/trips';
import { ArrowLeft, MessageCircle, NotebookPen } from 'lucide-react';
import { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Trip',
};

export default async function TripDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const [trip, currentUser] = await Promise.all([
    getTrip(id),
    getCurrentUser(),
  ]);

  if (!trip) {
    return (
      <div>
        <Link
          href="/trips"
          className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to trips
        </Link>
        <div className="rounded-[var(--radius)] border border-dashed border-border p-10 text-center">
          <h1 className="text-2xl font-semibold">Trip not found</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            It may have been deleted, or you don&apos;t have access to it.
          </p>
        </div>
      </div>
    );
  }

  const isOwner = currentUser?.id === trip.ownerId;
  const collaborators = isOwner ? await listCollaborators(trip.id) : [];

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/trips"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to trips
        </Link>
        {isOwner ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/messages?tripId=${trip.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius)] border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted"
            >
              <MessageCircle className="h-4 w-4 text-primary" aria-hidden="true" />
              Trip Chat
            </Link>
            <Link
              href={`/posts/new?linkedTripId=${trip.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius)] border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted"
            >
              <NotebookPen className="h-4 w-4" aria-hidden="true" />
              Post this trip
            </Link>
            <DeleteTripButton tripId={trip.id} />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/messages?tripId=${trip.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius)] border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted"
            >
              <MessageCircle className="h-4 w-4 text-primary" aria-hidden="true" />
              Trip Chat
            </Link>
            <RemixButton tripId={trip.id} />
          </div>
        )}
      </div>

      <TripHeroBanner destination={trip.destination} title={trip.title} />

      {isOwner ? (
        <div className="mb-6">
          <TripSettingsPanel trip={trip} />
        </div>
      ) : trip.myRole ? (
        <div className="mb-4 inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          Collaborator · {trip.myRole === 'EDITOR' ? 'Can edit' : 'View only'}
        </div>
      ) : null}

      <ItineraryEditor trip={trip} />
      {isOwner ? (
        <div className="mt-8">
          <CollaboratorsPanel tripId={trip.id} collaborators={collaborators} />
        </div>
      ) : null}
    </div>
  );
}
