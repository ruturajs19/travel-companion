'use server';

import { ApiError, ApiUnreachableError } from '@/lib/api-client';
import { executeWithAuth } from '@/lib/session';
import {
  deleteTripRequest,
  generateTripRequest,
  updateTripRequest,
} from '@/lib/trips-api';
import {
  budgetLevelSchema,
  generateItineraryRequestSchema,
  updateTripRequestSchema,
  visibilitySchema,
} from '@travel-companion/contracts';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

export interface GenerateFormState {
  error?: string;
  fieldErrors?: Record<string, string>;
}

export async function generateTripAction(
  _prev: GenerateFormState,
  formData: FormData,
): Promise<GenerateFormState> {
  const interestsRaw = (formData.get('interests') as string) || '';
  const interests = interestsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed = generateItineraryRequestSchema.safeParse({
    destination: formData.get('destination') as string,
    durationDays: Number(formData.get('durationDays')),
    interests,
    budgetLevel: budgetLevelSchema.safeParse(formData.get('budgetLevel'))
      .success
      ? formData.get('budgetLevel')
      : undefined,
    notes: (formData.get('notes') as string) || undefined,
  });

  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const first = issue.path[0];
      const key = typeof first === 'string' ? first : '';
      if (key && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { fieldErrors };
  }

  let tripId: string;
  try {
    const trip = await executeWithAuth((token) =>
      generateTripRequest(token, parsed.data),
    );
    tripId = trip.id;
  } catch (error) {
    if (error instanceof ApiUnreachableError) {
      return {
        error: error.message || 'The server is waking up. Please try again in a few seconds.',
      };
    }
    if (error instanceof ApiError) {
      if (error.status === 401) {
        return { error: 'Your session has expired. Please sign in again.' };
      }
      if (error.status === 429) {
        return { error: 'AI request limit reached. Please try again shortly.' };
      }
      if (error.status === 503) {
        return {
          error: 'The AI service is temporarily unavailable. Please try again.',
        };
      }
      if (error.status === 502) {
        return {
          error: 'The AI response could not be understood. Please try again.',
        };
      }
    }
    return { error: 'Could not generate your itinerary. Please try again.' };
  }

  revalidatePath('/trips');
  redirect(`/trips/${tripId}`);
}

export async function updateTripAction(
  tripId: string,
  _prev: { error?: string; success?: boolean },
  formData: FormData,
): Promise<{ error?: string; success?: boolean }> {
  const title = ((formData.get('title') as string) || '').trim();
  const startRaw = ((formData.get('startDate') as string) || '').trim();
  const endRaw = ((formData.get('endDate') as string) || '').trim();
  const visibilityRaw = (formData.get('visibility') as string) || '';
  const budgetRaw = (formData.get('budgetLevel') as string) || '';

  const startDate = startRaw ? new Date(`${startRaw}T00:00:00.000Z`).toISOString() : null;
  const endDate = endRaw ? new Date(`${endRaw}T00:00:00.000Z`).toISOString() : null;

  if (startDate && endDate && endDate < startDate) {
    return { error: 'End date cannot be before start date.' };
  }

  const parsed = updateTripRequestSchema.safeParse({
    title: title || undefined,
    startDate,
    endDate,
    visibility: visibilitySchema.safeParse(visibilityRaw).success
      ? visibilityRaw
      : undefined,
    budgetLevel: budgetRaw
      ? budgetLevelSchema.safeParse(budgetRaw).success
        ? budgetRaw
        : undefined
      : null,
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Invalid trip settings.',
    };
  }

  try {
    await executeWithAuth((token) =>
      updateTripRequest(token, tripId, parsed.data),
    );
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : 'Unable to update trip settings.',
    };
  }

  revalidatePath(`/trips/${tripId}`);
  revalidatePath('/trips');
  return { success: true };
}

export async function deleteTripAction(formData: FormData): Promise<void> {
  const id = formData.get('id') as string;
  if (id) {
    try {
      await executeWithAuth((token) => deleteTripRequest(token, id));
    } catch {
      // ignore
    }
  }
  revalidatePath('/trips');
  redirect('/trips');
}
