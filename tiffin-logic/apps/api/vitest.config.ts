import { existsSync } from 'node:fs';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/**
 * Tests are hermetic by default: Supabase and AI credentials are blanked, so
 * `npm test` always runs against in-memory storage and the rules provider and
 * can never touch a real database or spend money on model calls — even when
 * the developer's shell or apps/api/.env has live credentials.
 *
 * `npm run test:live` (TEST_LIVE=1) loads apps/api/.env instead, which enables
 * the Supabase round-trip suite and runs the e2e tests against that project.
 */
const live = process.env.TEST_LIVE === '1';
if (live && existsSync('.env')) process.loadEnvFile('.env');

const hermeticEnv = {
  SUPABASE_URL: '',
  SUPABASE_SERVICE_ROLE_KEY: '',
  AI_API_KEY: '',
};

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.test.ts'],
    env: live ? { NODE_ENV: 'test' } : { NODE_ENV: 'test', ...hermeticEnv },
  },
  // NestJS needs `emitDecoratorMetadata` for constructor injection. Vitest's
  // default esbuild transform drops it, so we use SWC (NestJS's recommended setup).
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: {
        target: 'es2022',
        parser: { syntax: 'typescript', decorators: true },
        transform: { legacyDecorator: true, decoratorMetadata: true },
      },
    }),
  ],
});
