import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
  // @workiz/shared is TypeScript source: bundle it into the server build.
  noExternal: ['@workiz/shared'],
});
