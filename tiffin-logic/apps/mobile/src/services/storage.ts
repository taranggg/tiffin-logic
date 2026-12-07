import AsyncStorage from '@react-native-async-storage/async-storage';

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
  /** The user's own market prices: ingredient id → ₹ per kg. Kept on this device. */
  prices: 'tiffin.prices',
  /** Shopping-list items added by hand or by the assistant, on top of the plan's list. */
  groceryExtras: 'tiffin.groceryExtras',
};

export type Lang = 'en' | 'hi';

export interface Settings {
  reminders: boolean;
  /** Older saved settings have no language: treat that as English. */
  lang?: Lang;
  /** The city the device was last in, from its location (only the name is kept). */
  area?: Area;
}

export interface Area {
  city: string;
  /** State, e.g. "Jharkhand". */
  region?: string;
  /** ISO time it was last read. */
  at: string;
}

export const defaultSettings: Settings = { reminders: true, lang: 'en' };
