import { Platform } from 'react-native';

/**
 * Resolves the Travel Companion API base URL.
 * - Uses EXPO_PUBLIC_API_URL when explicitly set (recommended for physical devices & prod).
 * - On Android emulator, defaults to 127.0.0.1:3001 (with `adb reverse tcp:3001 tcp:3001`)
 *   to avoid OkHttp/Expo Go stalls on 10.0.2.2 on newer API levels.
 * - On iOS simulator & web preview, defaults to localhost:3001.
 */
export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  if (Platform.OS === 'android') {
    return 'http://127.0.0.1:3001/api/v1';
  }
  return 'http://localhost:3001/api/v1';
}

export function getSocketUrl(): string {
  const apiUrl = getApiBaseUrl();
  try {
    return new URL(apiUrl).origin;
  } catch {
    return apiUrl.replace(/\/api\/v\d+\/?$/, '');
  }
}

export const OAUTH_REDIRECT_SCHEME = 'travelcompanion';
export const OAUTH_CALLBACK_URL = `${OAUTH_REDIRECT_SCHEME}://auth/callback`;
