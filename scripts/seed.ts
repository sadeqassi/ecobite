/**
 * Seeds one demo vendor (with an active listing) and one demo consumer,
 * for manual smoke-testing without going through the signup forms.
 * Safe to re-run — skips anything that already exists.
 *
 * Usage: npm run db:seed
 */
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { listings, users, vendorProfiles } from "../src/db/schema";

async function main() {
  const vendorEmail = "vendor@demo.ecobite";
  const consumerEmail = "consumer@demo.ecobite";
  const password = "password123";
  const passwordHash = await bcrypt.hash(password, 10);

  let vendorUser = await db.query.users.findFirst({
    where: eq(users.email, vendorEmail),
  });
  if (!vendorUser) {
    [vendorUser] = await db
      .insert(users)
      .values({
        email: vendorEmail,
        passwordHash,
        name: "Demo Bakery Owner",
        role: "VENDOR",
      })
      .returning();
    console.log(`Created vendor user: ${vendorEmail} / ${password}`);
  }

  let profile = await db.query.vendorProfiles.findFirst({
    where: eq(vendorProfiles.userId, vendorUser.id),
  });
  if (!profile) {
    // San Francisco Ferry Building — arbitrary demo coordinates.
    [profile] = await db
      .insert(vendorProfiles)
      .values({
        userId: vendorUser.id,
        businessName: "Demo Corner Bakery",
        address: "1 Ferry Building, San Francisco, CA",
        lat: 37.7955,
        lng: -122.3937,
      })
      .returning();
    console.log("Created vendor profile: Demo Corner Bakery");
  }

  const existingListing = await db.query.listings.findFirst({
    where: eq(listings.vendorId, profile.id),
  });
  if (!existingListing) {
    const pickupStart = new Date();
    pickupStart.setHours(pickupStart.getHours() + 2);
    const pickupEnd = new Date();
    pickupEnd.setHours(pickupEnd.getHours() + 4);

    await db.insert(listings).values({
      vendorId: profile.id,
      title: "Assorted pastry box (end of day)",
      description: "Croissants, muffins, and a loaf of sourdough.",
      originalPriceCents: 2400,
      discountedPriceCents: 900,
      quantityTotal: 5,
      quantityAvailable: 5,
      pickupStart,
      pickupEnd,
      lat: profile.lat,
      lng: profile.lng,
    });
    console.log("Created demo listing: Assorted pastry box");
  }

  const consumerUser = await db.query.users.findFirst({
    where: eq(users.email, consumerEmail),
  });
  if (!consumerUser) {
    await db.insert(users).values({
      email: consumerEmail,
      passwordHash,
      name: "Demo Shopper",
      role: "CONSUMER",
    });
    console.log(`Created consumer user: ${consumerEmail} / ${password}`);
  }

  console.log("\nSeed complete. Demo coordinates: 37.7955, -122.3937");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
