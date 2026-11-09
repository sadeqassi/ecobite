import { randomUUID } from "node:crypto";
import { db } from "@/db";
import { listings, users, vendorProfiles } from "@/db/schema";

// Test-data builders. They write through `@/db`, which inside a test is
// whichever database the tier's setup file mocked in.

export async function createUser(
  overrides: Partial<typeof users.$inferInsert> = {},
) {
  const [user] = await db
    .insert(users)
    .values({
      email: `user-${randomUUID()}@test.ecobite`,
      passwordHash: "not-a-real-hash",
      name: "Test User",
      role: "CONSUMER",
      ...overrides,
    })
    .returning();
  return user;
}

export async function createVendor(
  overrides: Partial<typeof vendorProfiles.$inferInsert> = {},
) {
  const user = await createUser({ role: "VENDOR" });
  const [profile] = await db
    .insert(vendorProfiles)
    .values({
      userId: user.id,
      businessName: "Test Bakery",
      address: "1 Test Street, London",
      lat: 51.5074,
      lng: -0.1278,
      ...overrides,
    })
    .returning();
  return { user, profile };
}

export async function createListing(
  vendorId: string,
  overrides: Partial<typeof listings.$inferInsert> = {},
) {
  const now = Date.now();
  const [listing] = await db
    .insert(listings)
    .values({
      vendorId,
      title: "Surprise bag",
      originalPriceCents: 700,
      discountedPriceCents: 250,
      quantityTotal: 3,
      quantityAvailable: 3,
      pickupStart: new Date(now + 2 * 60 * 60 * 1000),
      pickupEnd: new Date(now + 3 * 60 * 60 * 1000),
      lat: 51.5074,
      lng: -0.1278,
      ...overrides,
    })
    .returning();
  return listing;
}
