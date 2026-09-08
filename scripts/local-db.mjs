/**
 * Zero-install local Postgres for development: runs a real embedded
 * Postgres (PGlite, compiled to WASM) and exposes it over the normal
 * Postgres wire protocol on localhost, so the regular `pg` driver (and
 * therefore Drizzle, migrations, everything else in this app) connects
 * to it exactly like any other Postgres server — no Docker, no Homebrew,
 * no admin rights needed.
 *
 * Data persists in .pglite-data/ between runs (gitignored).
 *
 * Usage: npm run db:local   (leave running in its own terminal tab)
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = Number(process.env.LOCAL_DB_PORT ?? 5432);

const db = new PGlite("./.pglite-data");
const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1" });

await server.start();
console.log(`Local Postgres ready at postgresql://postgres@127.0.0.1:${port}/postgres`);
console.log("Leave this running, then in another terminal: npm run db:migrate && npm run db:seed && npm run dev");

process.on("SIGINT", async () => {
  await server.stop();
  await db.close();
  process.exit(0);
});
