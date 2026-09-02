import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import path from "node:path";

// Local dev / MVP uses SQLite (zero-config, file-based). Swap to Postgres
// for production by installing `pg` + `drizzle-orm/node-postgres`, pointing
// DATABASE_URL at a managed Postgres instance (Neon/Supabase/Railway all
// work well on Vercel), and re-running `npm run db:generate && db:migrate`
// against that connection — the schema.ts column types are compatible with
// both (see README "Moving to Postgres for production").

const dbPath =
  process.env.DATABASE_URL?.replace(/^file:/, "") ??
  path.join(process.cwd(), "dev.db");

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
