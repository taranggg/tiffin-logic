import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Small things the app remembers on this device: which groceries you ticked,
 * which meals you cooked, your reminder switch. None of it is money or
 * nutrition, so none of it needs the server.
 *
 * Storage trouble never breaks a screen: reads fall back to the default and
 * failed writes keep the in-memory value.
 */
export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* keep the in-memory copy */
  }
}

/**
 * State that persists under `key`. `ready` is false until the stored value
 * has been read, so screens can avoid flashing the default.
 */
export function usePersisted<T>(key: string | null, fallback: T): [T, (next: T | ((prev: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  const keyRef = useRef(key);
  keyRef.current = key;
  const fallbackRef = useRef(fallback);

  useEffect(() => {
    let alive = true;
    setReady(false);
    if (!key) {
      setValue(fallbackRef.current);
      setReady(true);
      return;
    }
    void readJson<T>(key, fallbackRef.current).then((v) => {
      if (!alive) return;
      setValue(v);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [key]);

  const update = useCallback((next: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      if (keyRef.current) void writeJson(keyRef.current, resolved);
      return resolved;
    });
  }, []);

  return [value, update, ready];
}

export const keys = {
  bought: (planId: string) => `tiffin.bought.${planId}`,
  cooked: (planId: string) => `tiffin.cooked.${planId}`,
  settings: 'tiffin.settings',
  lastPlan: 'tiffin.lastPlanId',
  /** Set once the first-launch intro has been seen or skipped. */
  seenIntro: 'tiffin.seenIntro',
  /** Dates (YYYY-MM-DD) on which at least one meal was cooked: the streak. */
  cookLog: 'tiffin.cookLog',
  /** Id of the plan built from "Peek at a sample week". */
  samplePlan: 'tiffin.samplePlanId',
};

export type Lang = 'en' | 'hi';

export interface Settings {
  reminders: boolean;
  /** Older saved settings have no language: treat that as English. */
  lang?: Lang;
}

export const defaultSettings: Settings = { reminders: true, lang: 'en' };
