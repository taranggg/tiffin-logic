import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, type Profile, type ProfileInput } from '../../api';
import { useAuth } from '../AuthProvider';

interface ProfileState {
  /** The signed-in account's profile. Null for guests, while loading, or when it could not be read. */
  profile: Profile | null;
  /** True while the profile for the current account is being fetched. */
  loading: boolean;
  /** Signed in, profile read, and account setup never finished. */
  needsSetup: boolean;
  /**
   * Read the profile again and return it. Safe to call straight after a
   * sign-in, before `user` has updated: the session token is already set.
   */
  refresh: () => Promise<Profile | null>;
  /** Save the whole profile; resolves with what the server stored. */
  save: (input: ProfileInput) => Promise<Profile>;
}

const Ctx = createContext<ProfileState | null>(null);

/**
 * The account's profile (name, household, diet, kitchen, tastes). Loaded
 * whenever the account changes, so a different person signing in on this
 * phone never sees the previous person's answers.
 */
export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(false);
  // Only the latest request may write: an older one finishing late must not win.
  const seq = useRef(0);

  const refresh = useCallback(async (): Promise<Profile | null> => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const next = await api.profile();
      if (mine === seq.current) setProfile(next);
      return next;
    } catch {
      if (mine === seq.current) setProfile(null);
      return null;
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      seq.current++;
      setProfile(null);
      setLoading(false);
      return;
    }
    // Another account's profile must not linger while this one loads.
    setProfile((p) => (p && p.user_id !== user.id ? null : p));
    void refresh();
  }, [user?.id, refresh]);

  const save = useCallback(async (input: ProfileInput) => {
    const saved = await api.saveProfile(input);
    seq.current++;
    setProfile(saved);
    setLoading(false);
    return saved;
  }, []);

  const value = useMemo<ProfileState>(
    () => ({
      profile,
      loading,
      needsSetup: !!user && !!profile && profile.user_id === user.id && !profile.onboarded,
      refresh,
      save,
    }),
    [profile, loading, user, refresh, save],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProfile(): ProfileState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}
