import { randomUUID } from "node:crypto";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, Pool } from "pg";
import * as schema from "@/db/schema";

const migrationsFolder = path.resolve(import.meta.dirname, "../../drizzle");

declare global {
  var __ecobiteDropTestDb: (() => Promise<void>) | undefined;
}

async function adminQuery(sql: string) {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/**
 * Creates a throwaway database on the TEST_DATABASE_URL server, applies
 * every migration, and returns a Drizzle client backed by a real connection
 * pool (so concurrent queries really run on separate connections).
 *
 * A whole database per test file rather than a schema, because the
 * generated migrations reference "public" explicitly.
 */
export async function createRealPgDb() {
  const baseUrl = process.env.TEST_DATABASE_URL;
  if (!baseUrl) throw new Error("TEST_DATABASE_URL is not set");

  const name = `ecobite_test_${randomUUID().replaceAll("-", "")}`;
  await adminQuery(`CREATE DATABASE "${name}"`);

  const url = new URL(baseUrl);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString(), max: 20 });
  const db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder });

  globalThis.__ecobiteDropTestDb = async () => {
    await pool.end();
    await adminQuery(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  };

  return db;
}
