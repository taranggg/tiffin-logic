import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Plans a guest built, remembered so they aren't lost at the sign-in screen.
 *
 * Only the ids are stored: the plan itself lives on the server, and the id is
 * the capability that lets its creator claim it later. Capped at 20 — past that
 * the list is a bug, not a user with twenty weeks of dinner plans.
 */
const KEY = 'tiffin.guest.plans';
const MAX = 20;

export async function rememberGuestPlan(id: string): Promise<void> {
  try {
    const ids = await pendingGuestPlans();
    if (ids.includes(id)) return;
    await AsyncStorage.setItem(KEY, JSON.stringify([id, ...ids].slice(0, MAX)));
  } catch {
    // Storage trouble must never break plan building — worst case the plan is
    // still open on screen and shareable by link.
  }
}

export async function pendingGuestPlans(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function forgetGuestPlan(id: string): Promise<void> {
  try {
    const ids = await pendingGuestPlans();
    await AsyncStorage.setItem(KEY, JSON.stringify(ids.filter((x) => x !== id)));
  } catch {
    /* ignore */
  }
}

export async function clearGuestPlans(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
