import { defineConfig } from 'tsup';

export default defineConfig({
  // The seed script ships in the image so it can run on Railway: `railway ssh -- node apps/server/dist/scripts/seed.js`
  entry: ['src/index.ts', 'src/scripts/seed.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
  // @workiz/shared is TypeScript source: bundle it into the server build.
  noExternal: ['@workiz/shared'],
});
