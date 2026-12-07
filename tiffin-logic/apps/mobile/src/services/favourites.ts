import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Hearted recipes, kept on this device. It's a personal bookmark list, not
 * account data, so it never touches the API.
 */
const KEY = 'tiffin.favourite.recipes';

export async function favouriteIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Flip a recipe in or out of favourites; resolves to the new state. */
export async function toggleFavourite(id: string): Promise<boolean> {
  const ids = await favouriteIds();
  const on = !ids.includes(id);
  const next = on ? [id, ...ids].slice(0, 200) : ids.filter((x) => x !== id);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage trouble only loses the bookmark */
  }
  return on;
}

/** Put a recipe in (or take it out of) favourites, whatever its state was. */
export async function setFavourite(id: string, on: boolean): Promise<void> {
  const ids = await favouriteIds();
  if (ids.includes(id) === on) return;
  await toggleFavourite(id);
}
