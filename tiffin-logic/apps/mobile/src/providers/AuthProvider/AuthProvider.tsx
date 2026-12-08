import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError, setAuthToken, setSessionRefresher, type AuthSession, type AuthUser } from '../../api';
import { clearSession, loadSession, saveSession, type StoredSession } from '../../services/sessionStorage';

interface AuthState {
  user: AuthUser | null;
  /** True until the stored session has been read (avoids a sign-in flash). */
  restoring: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** 'verify' when the email must be confirmed with an emailed code before signing in. */
  signUp: (email: string, password: string) => Promise<'signed_in' | 'verify'>;
  /** Email a one-time code; resolves once it has been sent. */
  sendOtp: (email: string, purpose?: 'signin' | 'signup') => Promise<void>;
  /** Sign in (or sign up) with the emailed code. */
  verifyOtp: (email: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** 401/403 mean the server rejected the session; anything else (offline, 5xx) is not the user's fault. */
const isRejected = (e: unknown) => e instanceof ApiError && (e.status === 401 || e.status === 403);

/**
 * Owns the signed-in session.
 *
 * Access tokens are short-lived. When one expires mid-use, the API client asks
 * this provider (via `setSessionRefresher`) to trade the refresh token for a
 * new session and replays the request, so people are not silently logged out
 * every hour. If the refresh itself is rejected, the user becomes a guest.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [restoring, setRestoring] = useState(true);
  const session = useRef<StoredSession | null>(null);

  const adopt = useCallback(async (next: AuthSession | StoredSession) => {
    session.current = next;
    setAuthToken(next.access_token);
    setUser(next.user);
    await saveSession(next);
  }, []);

  const drop = useCallback(async () => {
    session.current = null;
    setAuthToken(null);
    setUser(null);
    await clearSession();
  }, []);

  // The API client calls this on a 401. Returns the new access token or null.
  useEffect(() => {
    setSessionRefresher(async () => {
      const refreshToken = session.current?.refresh_token;
      if (!refreshToken) return null;
      try {
        const next = await api.refresh(refreshToken);
        await adopt(next);
        return next.access_token;
      } catch (e) {
        if (isRejected(e)) await drop();
        return null;
      }
    });
    return () => setSessionRefresher(null);
  }, [adopt, drop]);

  // Restore a saved session on boot so users don't sign in every launch.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const stored = await loadSession();
        if (!stored) return;
        session.current = stored;
        setAuthToken(stored.access_token);
        // Confirm with the server, not just the disk. An expired access token
        // is refreshed transparently by the client before this resolves.
        const me = await api.me();
        if (alive) setUser(me);
      } catch (e) {
        if (isRejected(e)) {
          // Revoked or expired beyond refresh: continue as a guest.
          await drop();
        } else if (alive && session.current) {
          // Offline or the server is down: keep the session and try again later
          // rather than signing the user out because the Wi-Fi blinked.
          setUser(session.current.user);
        }
      } finally {
        if (alive) setRestoring(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [drop]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await adopt(await api.signIn(email, password));
    },
    [adopt],
  );

  const signUp = useCallback(
    async (email: string, password: string): Promise<'signed_in' | 'verify'> => {
      const result = await api.signUp(email, password);
      if ('verification_required' in result) return 'verify';
      await adopt(result);
      return 'signed_in';
    },
    [adopt],
  );

  const sendOtp = useCallback(async (email: string, purpose: 'signin' | 'signup' = 'signin') => {
    await api.sendOtp(email, purpose);
  }, []);

  const verifyOtp = useCallback(
    async (email: string, code: string) => {
      await adopt(await api.verifyOtp(email, code));
    },
    [adopt],
  );

  const value = useMemo(
    () => ({ user, restoring, signIn, signUp, sendOtp, verifyOtp, signOut: drop }),
    [user, restoring, signIn, signUp, sendOtp, verifyOtp, drop],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
