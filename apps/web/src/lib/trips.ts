import { executeWithAuth } from './session';
import {
  Trip,
  TripCollaborator,
  TripSummary,
} from '@travel-companion/contracts';
import {
  listTripsRequest,
  getTripRequest,
  getPublicTripRequest,
} from './trips-api';
import { listCollaboratorsRequest } from './collaborators-api';

async function withAuth<T>(
  call: (token: string) => Promise<T>,
): Promise<T | null> {
  try {
    return await executeWithAuth(call);
  } catch {
    return null;
  }
}

export function listTrips(): Promise<TripSummary[] | null> {
  return withAuth((token) => listTripsRequest(token));
}

export async function listCollaborators(
  tripId: string,
): Promise<TripCollaborator[]> {
  try {
    return await executeWithAuth((token) => listCollaboratorsRequest(token, tripId));
  } catch {
    return [];
  }
}

export async function getTrip(id: string): Promise<Trip | null> {
  const authed = await withAuth((token) => getTripRequest(token, id));
  if (authed) return authed;
  try {
    return await getPublicTripRequest(id);
  } catch {
    return null;
  }
}

