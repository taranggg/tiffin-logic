import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// NestJS needs `emitDecoratorMetadata` for constructor injection.
// Vitest's default esbuild transform drops it, so we use SWC (NestJS's
// recommended setup for Vitest).
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.test.ts'],
  },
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
