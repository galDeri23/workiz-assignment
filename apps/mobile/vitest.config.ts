import { defineConfig } from 'vitest/config';

/** Unit tests for the app's pure logic (src/lib). Screens are checked in the running app. */
export default defineConfig({
  test: { include: ['src/lib/**/*.test.ts'] },
});
