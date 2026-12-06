import { defineConfig } from 'vitest/config';

// Unit tests cover the pure logic behind the screens (validation, error
// wording, the journey reducer, plan maths, formatting). They run in Node:
// nothing under tests/ imports React Native.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
