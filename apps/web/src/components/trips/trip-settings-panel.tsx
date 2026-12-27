'use client';

import { updateTripAction } from '@/app/(app)/trips/actions';
import { SubmitButton } from '@/components/auth/submit-button';
import { Input } from '@/components/ui/input';
import type { Trip } from '@travel-companion/contracts';
import { Settings2 } from 'lucide-react';
import { useActionState, useState } from 'react';

function toDateInput(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function TripSettingsPanel({
  trip,
}: {
  trip: Trip;
}): React.ReactElement {
  const [open, setOpen] = useState(false);
  const boundAction = updateTripAction.bind(null, trip.id);
  const [state, formAction] = useActionState(boundAction, {});

  return (
    <section className="rounded-[var(--radius)] border border-border bg-card">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-sm font-semibold hover:bg-muted/40"
      >
        <span className="flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-primary" aria-hidden="true" />
          Trip settings &amp; visibility
        </span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          {trip.visibility}
        </span>
      </button>

      {open ? (
        <form
          action={formAction}
          className="flex flex-col gap-3 border-t border-border p-4"
        >
          {state.error ? (
            <p
              role="alert"
              className="rounded-md bg-red-500/10 px-3 py-2 text-xs text-red-600"
            >
              {state.error}
            </p>
          ) : null}
          {state.success ? (
            <p
              role="status"
              className="rounded-md bg-primary/10 px-3 py-2 text-xs text-primary"
            >
              Trip settings saved.
            </p>
          ) : null}

          <div className="flex flex-col gap-1">
            <label htmlFor="trip-title" className="text-xs font-medium">
              Title
            </label>
            <Input
              id="trip-title"
              name="title"
              defaultValue={trip.title}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="trip-start" className="text-xs font-medium">
                Start date
              </label>
              <Input
                id="trip-start"
                name="startDate"
                type="date"
                defaultValue={toDateInput(trip.startDate)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="trip-end" className="text-xs font-medium">
                End date
              </label>
              <Input
                id="trip-end"
                name="endDate"
                type="date"
                defaultValue={toDateInput(trip.endDate)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="trip-visibility" className="text-xs font-medium">
                Visibility
              </label>
              <select
                id="trip-visibility"
                name="visibility"
                defaultValue={trip.visibility}
                className="h-10 rounded-[var(--radius)] border border-border bg-background px-3 text-sm"
              >
                <option value="PRIVATE">Private (owner &amp; collaborators)</option>
                <option value="UNLISTED">Unlisted (anyone with link / blog)</option>
                <option value="PUBLIC">Public</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="trip-budget" className="text-xs font-medium">
                Budget level
              </label>
              <select
                id="trip-budget"
                name="budgetLevel"
                defaultValue={trip.budgetLevel ?? ''}
                className="h-10 rounded-[var(--radius)] border border-border bg-background px-3 text-sm"
              >
                <option value="">Not set</option>
                <option value="LOW">Budget</option>
                <option value="MEDIUM">Moderate</option>
                <option value="HIGH">Luxury</option>
              </select>
            </div>
          </div>

          <div>
            <SubmitButton pendingLabel="Saving...">Save settings</SubmitButton>
          </div>
        </form>
      ) : null}
    </section>
  );
}
