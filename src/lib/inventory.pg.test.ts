import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db } from "@/db";
import { listings } from "@/db/schema";
import { reserveListingStock } from "@/lib/inventory";
import { createListing, createVendor } from "../../test/helpers/factories";

describe("reserveListingStock under real concurrency", () => {
  it("sells the last unit exactly once when many buyers race for it", async () => {
    const { profile } = await createVendor();
    const listing = await createListing(profile.id, {
      quantityTotal: 1,
      quantityAvailable: 1,
    });

    const buyers = 15;
    const results = await Promise.all(
      Array.from({ length: buyers }, () => reserveListingStock(listing.id, 1)),
    );

    const winners = results.filter((r) => r !== null);
    expect(winners).toHaveLength(1);

    const after = await db.query.listings.findFirst({
      where: eq(listings.id, listing.id),
    });
    expect(after?.quantityAvailable).toBe(0);
    expect(after?.status).toBe("SOLD_OUT");
  });
});
