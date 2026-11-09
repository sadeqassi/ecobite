import path from "node:path";
import { defineConfig } from "vitest/config";

// Two test tiers (see README "Tests"):
//
// - fast: `*.test.ts`. `@/db` is swapped for an in-memory PGlite database,
//   fresh per test file, with the real drizzle/ migrations applied. No
//   setup needed — runs anywhere `npm install` has run.
// - pg:   `*.pg.test.ts`. Real Postgres, for things PGlite can't show
//   (it's single-connection, so no genuine concurrency). Each test file gets
//   its own throwaway database on TEST_DATABASE_URL. Only enabled when that
//   variable is set — CI always sets it.
const alias = { "@": path.resolve(import.meta.dirname, "src") };
const hasRealPostgres = Boolean(process.env.TEST_DATABASE_URL);

if (!hasRealPostgres) {
  console.warn(
    "[vitest] TEST_DATABASE_URL not set: skipping the real-Postgres tier (*.pg.test.ts).",
  );
}

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "fast",
          environment: "node",
          include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
          exclude: ["**/*.pg.test.ts", "**/node_modules/**"],
          setupFiles: ["test/setup/fast.ts"],
          // PGlite boot + migrations take a moment on the first test.
          hookTimeout: 30_000,
        },
      },
      ...(hasRealPostgres
        ? [
            {
              resolve: { alias },
              test: {
                name: "pg",
                environment: "node",
                include: ["src/**/*.pg.test.ts", "scripts/**/*.pg.test.ts"],
                setupFiles: ["test/setup/pg.ts"],
                testTimeout: 30_000,
                hookTimeout: 60_000,
              },
            },
          ]
        : []),
    ],
  },
});
