import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Tests share one Redis DB, so test files must not run in parallel.
    fileParallelism: false,
  },
});
