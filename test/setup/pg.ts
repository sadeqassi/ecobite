import { afterAll, vi } from "vitest";

// Every module that imports `@/db` gets this file's own throwaway database
// on the real Postgres server at TEST_DATABASE_URL.
vi.mock("@/db", async () => {
  const { createRealPgDb } = await import("../helpers/pg-db");
  return { db: await createRealPgDb() };
});

afterAll(async () => {
  await globalThis.__ecobiteDropTestDb?.();
  globalThis.__ecobiteDropTestDb = undefined;
});
