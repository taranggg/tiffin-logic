import * as Location from 'expo-location';
import { Platform } from 'react-native';
import type { Area } from './storage';

/**
 * The device's city, from its own location services.
 *
 * Coordinates are turned into a place name by the phone's built-in geocoder
 * and then dropped: only the city and state are kept, on the device. Nothing
 * is sent to our server or a third-party service. On the web the browser has
 * no offline geocoder, so this reports `unsupported` instead.
 */
export type AreaResult =
  | { ok: true; area: Area }
  | { ok: false; reason: 'denied' | 'unsupported' | 'unavailable' };

/** True when location was already allowed, so it can be read without a prompt. */
export async function locationAllowed(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

/**
 * Read the current city. With `ask`, shows the system permission prompt if
 * needed; without it, only works when permission was already given.
 */
export async function detectArea(ask: boolean): Promise<AreaResult> {
  if (Platform.OS === 'web') return { ok: false, reason: 'unsupported' };
  try {
    const perm = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted') return { ok: false, reason: 'denied' };

    // A city doesn't need GPS precision: a recent fix is fine, else a quick low-power one.
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    const [place] = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
    const city = place?.city ?? place?.subregion ?? place?.district ?? place?.region;
    if (!city) return { ok: false, reason: 'unavailable' };
    return { ok: true, area: { city, region: place?.region ?? undefined, at: new Date().toISOString() } };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/** Prices in the app are Ranchi mandi rates; true when the user is somewhere else. */
export function outsideRanchi(area?: Area): boolean {
  return !!area && !/ranchi/i.test(area.city);
}
