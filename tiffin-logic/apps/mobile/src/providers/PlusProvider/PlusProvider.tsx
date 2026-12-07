import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, type Entitlements, type PlusFeature } from '../../api';
import { useAuth } from '../AuthProvider';

interface PlusState {
  /** Null while loading, for guests, or when the server could not be asked. */
  entitlements: Entitlements | null;
  isPlus: boolean;
  /** True when this account has the feature. Guests and errors count as Free. */
  has: (feature: PlusFeature) => boolean;
  refresh: () => Promise<void>;
  /** Adopt entitlements a checkout/cancel call returned, without another round trip. */
  adopt: (next: Entitlements) => void;
}

const Ctx = createContext<PlusState | null>(null);

/**
 * Tiffin Logic Plus, as the app sees it. The API is the authority — it answers
 * 402 for anything locked — and this only mirrors it so screens can draw locks
 * before a tap instead of after one.
 */
export function PlusProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [entitlements, setEntitlements] = useState<Entitlements | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setEntitlements(null);
      return;
    }
    try {
      setEntitlements(await api.entitlements());
    } catch {
      setEntitlements(null);
    }
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<PlusState>(
    () => ({
      entitlements,
      isPlus: entitlements?.tier === 'plus',
      has: (feature) => !!entitlements?.features[feature],
      refresh,
      adopt: setEntitlements,
    }),
    [entitlements, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlus(): PlusState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePlus must be used inside <PlusProvider>');
  return ctx;
}
