import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AuthSession } from '../api';

/**
 * Where the signed-in session lives on this device.
 *
 * Phones keep it in the OS keychain / keystore (expo-secure-store), not in
 * AsyncStorage, which is a plain file any backup or rooted device can read.
 * The web has no keychain, so it falls back to AsyncStorage (localStorage).
 *
 * Only what is needed to resume is stored: the tokens and the user. That also
 * keeps the value under the keychain's comfortable size.
 */
const KEY = 'tiffin.auth.session';
const secure = Platform.OS !== 'web';

export type StoredSession = Pick<AuthSession, 'access_token' | 'refresh_token' | 'user'>;

function slim(session: AuthSession | StoredSession): StoredSession {
  return { access_token: session.access_token, refresh_token: session.refresh_token, user: session.user };
}

function parse(raw: string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<StoredSession> | null;
    return s?.access_token && s.refresh_token && s.user ? (s as StoredSession) : null;
  } catch {
    return null;
  }
}

export async function loadSession(): Promise<StoredSession | null> {
  try {
    if (!secure) return parse(await AsyncStorage.getItem(KEY));
    const stored = parse(await SecureStore.getItemAsync(KEY));
    if (stored) return stored;
    // One-time move: older builds kept the session in AsyncStorage.
    const legacy = parse(await AsyncStorage.getItem(KEY));
    if (legacy) {
      await saveSession(legacy);
      await AsyncStorage.removeItem(KEY);
    }
    return legacy;
  } catch {
    return null;
  }
}

export async function saveSession(session: AuthSession | StoredSession): Promise<void> {
  const raw = JSON.stringify(slim(session));
  try {
    if (secure) await SecureStore.setItemAsync(KEY, raw);
    else await AsyncStorage.setItem(KEY, raw);
  } catch {
    // Not fatal: the session still works until the app is closed.
  }
}

export async function clearSession(): Promise<void> {
  await Promise.allSettled([
    secure ? SecureStore.deleteItemAsync(KEY) : Promise.resolve(),
    AsyncStorage.removeItem(KEY),
  ]);
}
