import { Platform } from 'react-native';

/**
 * Build-time configuration. Expo inlines `EXPO_PUBLIC_*` variables when the
 * bundle is built, so these are fixed per build, never secret.
 *
 * - API_BASE_URL: where the Tiffin Logic API lives. The web build is served
 *   by server.mjs, which proxies the API on the same origin, so '' (relative)
 *   is right there; a phone in development talks to the dev machine.
 */
export const API_BASE_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? '' : 'http://localhost:3001');
