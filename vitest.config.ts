import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The files share one database, so they take turns.
    fileParallelism: false,
    globalSetup: "./tests/database.ts",
    hookTimeout: 120_000,
    testTimeout: 20_000,
  },
});
