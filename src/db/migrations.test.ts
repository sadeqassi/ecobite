import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { createListing, createVendor } from "../../test/helpers/factories";

describe("test database (fast tier)", () => {
  it("has every table from the drizzle/ migrations", async () => {
    const result = await db.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' order by table_name
    `);
    const tables = result.rows.map((r) => r.table_name);
    expect(tables).toEqual(
      expect.arrayContaining([
        "users",
        "vendor_profiles",
        "listings",
        "orders",
        "payment_events",
        "notification_log",
      ]),
    );
  });

  it("can insert and read back through the schema", async () => {
    const { profile } = await createVendor();
    const listing = await createListing(profile.id);
    const found = await db.query.listings.findFirst({
      where: (l, { eq }) => eq(l.id, listing.id),
    });
    expect(found?.vendorId).toBe(profile.id);
  });
});
