/**
 * Seeds demo accounts + a listing for local smoke-testing. Local/test
 * databases only: refuses to run when NODE_ENV=production, and is not part
 * of any build or deploy script. See scripts/lib/seed-demo.ts.
 *
 * Usage: npm run db:seed
 */
import { seedDemoData } from "./lib/seed-demo";

seedDemoData()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
