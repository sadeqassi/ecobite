import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);
await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
console.log(`Migrated ${process.env.DATABASE_URL?.replace(/:[^:@]*@/, ":***@")}`);
await pool.end();
