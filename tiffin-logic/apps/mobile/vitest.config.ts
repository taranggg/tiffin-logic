import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests cover the pure logic behind the screens (validation, error
// wording, the journey reducer, plan maths, formatting). They run in Node:
// nothing under tests/ imports React Native.
export default defineConfig({
  // src/config/env.ts reads expo-constants, which needs the native Expo
  // runtime at import time. Tests run in plain Node, so they get a stub.
  resolve: {
    alias: { 'expo-constants': fileURLToPath(new URL('./tests/stubs/expo-constants.ts', import.meta.url)) },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
