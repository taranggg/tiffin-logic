import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_PORT = 3001;

/**
 * Where a native build reaches the API when EXPO_PUBLIC_API_URL is unset.
 * `localhost` on an Android emulator or a physical phone is the device itself,
 * so in development we reuse the host Metro was loaded from (the dev machine's
 * LAN address, e.g. "192.168.1.7:8081") and swap in the API port.
 */
function nativeDefaultApiUrl(): string {
  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(':')[0];
  return `http://${host || 'localhost'}:${API_PORT}`;
}

/**
 * Where the web app reaches the API when EXPO_PUBLIC_API_URL is unset.
 * server.mjs (`npm run app:web`) proxies the API on the same origin, so a
 * relative URL is right there. The Expo dev server (Metro, :8081) proxies
 * nothing and answers unknown paths with index.html, so in development the
 * app calls the API port directly instead (the API allows any origin in dev).
 */
function webDefaultApiUrl(): string {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && typeof window !== 'undefined' && window.location?.port === '8081') {
    return `${window.location.protocol}//${window.location.hostname}:${API_PORT}`;
  }
  return '';
}

/**
 * Build-time configuration. Expo inlines `EXPO_PUBLIC_*` variables when the
 * bundle is built, so these are fixed per build, never secret.
 *
 * - API_BASE_URL: where the Tiffin Logic API lives. The web build is served
 *   by server.mjs, which proxies the API on the same origin, so '' (relative)
 *   is right there; a native dev build talks to the dev machine.
 */
export const API_BASE_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? webDefaultApiUrl() : nativeDefaultApiUrl());
