/**
 * Seeds demo accounts + a listing for local smoke-testing. Local/test
 * databases only: refuses to run when NODE_ENV=production, and is not part
 * of any build or deploy script. See scripts/lib/seed-demo.ts.
 *
 * Usage: npm run db:seed
 */
import { db } from "../src/db";
import { seedDemoData } from "./lib/seed-demo";

// Close the pool and let Node exit on its own (exitCode, not
// process.exit()): process.exit() can cut the socket before the disconnect
// is flushed, and the PGlite dev server (npm run db:local) then refuses
// every later connection until it is restarted.
seedDemoData()
  .then(() => 0)
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    return 1;
  })
  .then(async (code) => {
    await db.$client.end().catch(() => {});
    process.exitCode = code;
  });
