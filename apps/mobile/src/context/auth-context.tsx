import type {
  LoginRequest,
  RegisterRequest,
  UserProfile,
} from '@travel-companion/contracts';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { authApi, usersApi } from '@/lib/api';
import { setUnauthorizedHandler } from '@/lib/api-client';
import { getApiBaseUrl, OAUTH_CALLBACK_URL } from '@/lib/config';
import { clearTokens, loadTokens, saveTokens } from '@/lib/token-storage';

WebBrowser.maybeCompleteAuthSession();

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  signIn: (input: LoginRequest) => Promise<void>;
  signUp: (input: RegisterRequest) => Promise<void>;
  signInWithGoogle: () => Promise<{ error?: string; cancelled?: boolean }>;
  completeOAuthCode: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(async () => {
    await clearTokens();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const profile = await usersApi.getMe();
    setUser(profile);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearSession();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const tokens = await loadTokens();
        if (!tokens) return;
        const profile = await usersApi.getMe();
        if (active) setUser(profile);
      } catch {
        await clearTokens();
        if (active) setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (input: LoginRequest) => {
    const result = await authApi.login(input);
    await saveTokens(result.tokens);
    setUser(result.user);
  }, []);

  const signUp = useCallback(async (input: RegisterRequest) => {
    const result = await authApi.register(input);
    await saveTokens(result.tokens);
    setUser(result.user);
  }, []);

  const completeOAuthCode = useCallback(async (code: string) => {
    const tokens = await authApi.exchangeOAuthCode(code);
    await saveTokens(tokens);
    const profile = await usersApi.getMe();
    setUser(profile);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    try {
      const startUrl = `${getApiBaseUrl()}/auth/google?platform=mobile`;
      const result = await WebBrowser.openAuthSessionAsync(
        startUrl,
        OAUTH_CALLBACK_URL,
      );

      if (result.type !== 'success' || !result.url) {
        return { cancelled: true };
      }

      const parsed = Linking.parse(result.url);
      const code = parsed.queryParams?.code;
      if (typeof code !== 'string' || !code) {
        return { error: 'Google sign-in did not return a valid code.' };
      }

      await completeOAuthCode(code);
      return {};
    } catch (err) {
      return {
        error:
          err instanceof Error ? err.message : 'Unable to sign in with Google.',
      };
    }
  }, [completeOAuthCode]);

  const signOut = useCallback(async () => {
    try {
      const tokens = await loadTokens();
      if (tokens?.refreshToken) {
        await authApi.logout(tokens.refreshToken).catch(() => undefined);
      }
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      signIn,
      signUp,
      signInWithGoogle,
      completeOAuthCode,
      signOut,
      refreshUser,
    }),
    [
      user,
      isLoading,
      signIn,
      signUp,
      signInWithGoogle,
      completeOAuthCode,
      signOut,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
