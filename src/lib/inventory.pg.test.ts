import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { listings } from "@/db/schema";
import { reserveListingStock } from "@/lib/inventory";
import { createListing, createVendor } from "../../test/helpers/factories";

// `db` is backed by a pg Pool in this tier (see test/helpers/pg-db.ts).
const pool = db.$client;

/** Poll until `n` sessions in this database are waiting on a row lock. */
async function waitForLockWaiters(n: number, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const { rows } = await pool.query<{ waiting: number }>(
      `select count(*)::int as waiting from pg_stat_activity
       where datname = current_database() and wait_event_type = 'Lock'`,
    );
    if (rows[0].waiting >= n) return;
    if (Date.now() > deadline) {
      throw new Error(`only ${rows[0].waiting}/${n} buyers reached the row lock`);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe("reserveListingStock under real concurrency", () => {
  it("sells the last unit exactly once when many buyers race for it", async () => {
    const { profile } = await createVendor();
    const listing = await createListing(profile.id, {
      quantityTotal: 1,
      quantityAvailable: 1,
    });
    const buyers = 15;

    // Fire-and-hope racing isn't enough: on a fast machine the first buyer
    // can finish before the rest even read, so a check-then-update
    // implementation (the original oversell bug) passes by luck. Instead,
    // hold the race open deliberately: a separate transaction takes the row
    // lock, every buyer runs up against it, and only once all of them are
    // blocked is the lock released. A naive read-then-write has by then
    // read "1 available" in every buyer and oversells every time; the real
    // conditional UPDATE re-checks its WHERE after the lock and sells once.
    const blocker = await pool.connect();
    let results: Awaited<ReturnType<typeof reserveListingStock>>[];
    try {
      await blocker.query("begin");
      await blocker.query("select 1 from listings where id = $1 for update", [
        listing.id,
      ]);

      const race = Promise.all(
        Array.from({ length: buyers }, () => reserveListingStock(listing.id, 1)),
      );
      await waitForLockWaiters(buyers);
      await blocker.query("commit");
      results = await race;
    } finally {
      blocker.release();
    }

    const winners = results.filter((r) => r !== null);
    expect(winners).toHaveLength(1);

    const after = await db.query.listings.findFirst({
      where: eq(listings.id, listing.id),
    });
    expect(after?.quantityAvailable).toBe(0);
    expect(after?.status).toBe("SOLD_OUT");
  });
});
