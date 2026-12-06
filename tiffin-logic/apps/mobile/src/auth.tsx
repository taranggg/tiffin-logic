import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setAuthToken, type AuthSession, type AuthUser } from './api';

const TOKEN_KEY = 'tiffin.auth.session';

interface AuthState {
  user: AuthUser | null;
  /** True until the stored session has been read (avoids a sign-in flash). */
  restoring: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [restoring, setRestoring] = useState(true);

  // Restore a saved session on boot so users don't sign in every launch.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(TOKEN_KEY);
        if (!raw) return;
        const session = JSON.parse(raw) as AuthSession;
        if (!session?.access_token) return;
        setAuthToken(session.access_token);
        // Confirm the token is still valid with the server, not just on disk.
        const me = await api.me();
        if (alive) setUser(me);
      } catch {
        // Expired or revoked: fall back to guest rather than showing an error.
        setAuthToken(null);
        await AsyncStorage.removeItem(TOKEN_KEY);
      } finally {
        if (alive) setRestoring(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const persist = useCallback(async (session: AuthSession) => {
    setAuthToken(session.access_token);
    await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify(session));
    setUser(session.user);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await persist(await api.signIn(email, password));
    },
    [persist],
  );

  const signUp = useCallback(
    async (email: string, password: string) => {
      await persist(await api.signUp(email, password));
    },
    [persist],
  );

  const signOut = useCallback(async () => {
    setAuthToken(null);
    await AsyncStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, restoring, signIn, signUp, signOut }),
    [user, restoring, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
