/**
 * Create (or promote) an ADMIN account. See scripts/lib/create-admin.ts
 * for the rules and `npm run admin:create -- --help` style usage.
 *
 * Writes to whatever DATABASE_URL points at, which it prints (password
 * redacted) so you can see where the account went.
 */
import {
  CreateAdminError,
  USAGE,
  createAdmin,
  resolveAdminInput,
} from "./lib/create-admin";
import { db } from "../src/db";

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    return;
  }
  if (!process.env.DATABASE_URL) {
    throw new CreateAdminError("DATABASE_URL is not set.");
  }

  const target = process.env.DATABASE_URL.replace(/:[^:@/]*@/, ":***@");
  const result = await createAdmin(resolveAdminInput(argv));

  const verb = {
    created: "Created admin",
    promoted: "Promoted to admin",
    unchanged: "Already an admin, nothing to do:",
  }[result.outcome];
  console.log(`${verb} ${result.email} (database: ${target})`);
}

// Close the pool and let Node exit on its own (exitCode, not
// process.exit()): process.exit() can cut the socket before the disconnect
// is flushed, and the PGlite dev server (npm run db:local) then refuses
// every later connection until it is restarted.
main()
  .then(() => 0)
  .catch((err) => {
    console.error(err instanceof CreateAdminError ? err.message : err);
    return 1;
  })
  .then(async (code) => {
    await db.$client.end().catch(() => {});
    process.exitCode = code;
  });
