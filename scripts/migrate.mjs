import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import path from "node:path";

const dbPath = (process.env.DATABASE_URL ?? "file:./dev.db").replace(
  /^file:/,
  "",
);

const sqlite = new Database(dbPath);
const db = drizzle(sqlite);
migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
console.log(`Migrated ${dbPath}`);
sqlite.close();
