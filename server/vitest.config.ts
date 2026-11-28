import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["tests/**/*.test.ts"],
        globalSetup: ["tests/globalSetup.ts"],
        setupFiles: ["tests/setup.ts"],
        // One process, one file at a time: all API tests share a single in-memory Postgres.
        pool: "forks",
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 60_000,
    },
});
