import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";

const migrationsFolder = path.resolve(import.meta.dirname, "../../drizzle");

/**
 * A brand-new in-memory Postgres (PGlite) with every migration in drizzle/
 * applied — the same SQL production runs, not a schema push.
 */
export async function createPgliteDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db;
}
