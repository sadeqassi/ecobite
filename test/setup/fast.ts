import { vi } from "vitest";

// Every module that imports `@/db` (app code, scripts, the test itself)
// gets this file's private PGlite database instead of a pg Pool.
vi.mock("@/db", async () => {
  const { createPgliteDb } = await import("../helpers/pglite-db");
  return { db: await createPgliteDb() };
});
