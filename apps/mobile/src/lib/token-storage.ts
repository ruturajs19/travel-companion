import type { AuthTokens } from '@travel-companion/contracts';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKENS_KEY = 'tc_auth_tokens';

// In-memory fallback for web preview where SecureStore is unavailable.
let memoryTokens: string | null = null;

async function writeRaw(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryTokens = value;
    try {
      window.localStorage?.setItem(TOKENS_KEY, value);
    } catch {
      // ignore storage errors
    }
    return;
  }
  await SecureStore.setItemAsync(TOKENS_KEY, value);
}

async function readRaw(): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (memoryTokens) return memoryTokens;
    try {
      return window.localStorage?.getItem(TOKENS_KEY) ?? null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(TOKENS_KEY);
}

async function deleteRaw(): Promise<void> {
  if (Platform.OS === 'web') {
    memoryTokens = null;
    try {
      window.localStorage?.removeItem(TOKENS_KEY);
    } catch {
      // ignore
    }
    return;
  }
  await SecureStore.deleteItemAsync(TOKENS_KEY);
}

export async function saveTokens(tokens: AuthTokens): Promise<void> {
  await writeRaw(JSON.stringify(tokens));
}

export async function loadTokens(): Promise<AuthTokens | null> {
  const raw = await readRaw();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthTokens>;
    if (
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string' &&
      typeof parsed.expiresIn === 'number'
    ) {
      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresIn: parsed.expiresIn,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearTokens(): Promise<void> {
  await deleteRaw();
}
