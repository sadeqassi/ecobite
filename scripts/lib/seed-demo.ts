/**
 * Demo data for local development and tests: one vendor (with an active
 * listing) and one consumer. Idempotent — skips anything that already
 * exists.
 *
 * Never part of a build or deploy. Refuses to run when
 * NODE_ENV=production so it can't plant known-password accounts in a
 * real database.
 */
import { hashPassword } from "../../src/lib/password";
import { eq } from "drizzle-orm";
import { db } from "../../src/db";
import { listings, users, vendorProfiles } from "../../src/db/schema";

export const DEMO_VENDOR_EMAIL = "vendor@demo.ecobite";
export const DEMO_CONSUMER_EMAIL = "consumer@demo.ecobite";
export const DEMO_PASSWORD = "password123";

export class SeedRefusedError extends Error {}

export function assertSeedAllowed(env: Record<string, string | undefined> = process.env) {
  if (env.NODE_ENV === "production") {
    throw new SeedRefusedError(
      "Refusing to seed: NODE_ENV=production. The demo seed creates accounts " +
        "with a published password and is for local/test databases only.",
    );
  }
}

export async function seedDemoData(
  log: (msg: string) => void = console.log,
  env: Record<string, string | undefined> = process.env,
) {
  assertSeedAllowed(env);

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  let vendorUser = await db.query.users.findFirst({
    where: eq(users.email, DEMO_VENDOR_EMAIL),
  });
  if (!vendorUser) {
    [vendorUser] = await db
      .insert(users)
      .values({
        email: DEMO_VENDOR_EMAIL,
        passwordHash,
        name: "Demo Bakery Owner",
        role: "VENDOR",
      })
      .returning();
    log(`Created vendor user: ${DEMO_VENDOR_EMAIL} / ${DEMO_PASSWORD}`);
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
    log("Created vendor profile: Demo Corner Bakery");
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
    log("Created demo listing: Assorted pastry box");
  }

  const consumerUser = await db.query.users.findFirst({
    where: eq(users.email, DEMO_CONSUMER_EMAIL),
  });
  if (!consumerUser) {
    await db.insert(users).values({
      email: DEMO_CONSUMER_EMAIL,
      passwordHash,
      name: "Demo Shopper",
      role: "CONSUMER",
    });
    log(`Created consumer user: ${DEMO_CONSUMER_EMAIL} / ${DEMO_PASSWORD}`);
  }

  log("\nSeed complete. Demo coordinates: 37.7955, -122.3937");
}
