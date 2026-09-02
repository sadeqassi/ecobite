import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

// Postgres for every environment (Neon/Supabase/Railway in production, any
// Postgres instance locally). DATABASE_URL must be a postgres:// connection
// string — see README "Local setup".
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export const db = drizzle(pool, { schema });
