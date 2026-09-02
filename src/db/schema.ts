import {
  sqliteTable,
  text,
  integer,
  real,
} from "drizzle-orm/sqlite-core";
import { relations, sql } from "drizzle-orm";

// --- Users -------------------------------------------------------------

export const ROLES = ["CONSUMER", "VENDOR", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const users = sqliteTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ROLES }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

// --- Vendor profiles -----------------------------------------------------
// One per VENDOR user. Holds the business location used for geolocation
// search and (later) the food-safety verification fields from FR-05.

export const vendorProfiles = sqliteTable("vendor_profiles", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  businessName: text("business_name").notNull(),
  address: text("address").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  // Placeholder for FR-05 (deferred to next pass): verification status.
  // Defaults to false so the UI/queries already branch on it correctly
  // once verification is built, without a schema migration later.
  verified: integer("verified", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

// --- Listings ------------------------------------------------------------

export const LISTING_STATUSES = [
  "ACTIVE",
  "SOLD_OUT",
  "EXPIRED",
  "CANCELLED",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const listings = sqliteTable("listings", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  vendorId: text("vendor_id")
    .notNull()
    .references(() => vendorProfiles.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  // Prices stored in cents to avoid floating point issues.
  originalPriceCents: integer("original_price_cents").notNull(),
  discountedPriceCents: integer("discounted_price_cents").notNull(),
  quantityTotal: integer("quantity_total").notNull(),
  quantityAvailable: integer("quantity_available").notNull(),
  pickupStart: integer("pickup_start", { mode: "timestamp" }).notNull(),
  pickupEnd: integer("pickup_end", { mode: "timestamp" }).notNull(),
  // Denormalized from the vendor profile at creation time so a listing
  // query never needs to join vendor_profiles just to filter by distance.
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  status: text("status", { enum: LISTING_STATUSES })
    .notNull()
    .default("ACTIVE"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

// --- Orders ----------------------------------------------------------------
// One order = one Stripe Checkout Session for one listing. MVP is single
// platform-as-merchant-of-record via Stripe Checkout; commissionCents is
// tracked now so real Stripe Connect vendor payouts are a swap-in later
// without a schema change (see README).

export const ORDER_STATUSES = [
  "PENDING",
  "PAID",
  "CANCELLED",
  "FULFILLED",
  "REFUNDED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PLATFORM_COMMISSION_RATE = 0.15; // BRD Section 9 — benchmark before locking in.

export const orders = sqliteTable("orders", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  listingId: text("listing_id")
    .notNull()
    .references(() => listings.id, { onDelete: "restrict" }),
  consumerId: text("consumer_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  quantity: integer("quantity").notNull(),
  amountCents: integer("amount_cents").notNull(),
  commissionCents: integer("commission_cents").notNull(),
  stripeSessionId: text("stripe_session_id").unique(),
  status: text("status", { enum: ORDER_STATUSES })
    .notNull()
    .default("PENDING"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

// --- Relations -------------------------------------------------------------
// Drizzle's relational query API (db.query.x.findMany({ with: {...} }))
// needs these declared explicitly; they don't affect the SQL schema itself.

export const usersRelations = relations(users, ({ one, many }) => ({
  vendorProfile: one(vendorProfiles, {
    fields: [users.id],
    references: [vendorProfiles.userId],
  }),
  orders: many(orders),
}));

export const vendorProfilesRelations = relations(
  vendorProfiles,
  ({ one, many }) => ({
    user: one(users, {
      fields: [vendorProfiles.userId],
      references: [users.id],
    }),
    listings: many(listings),
  }),
);

export const listingsRelations = relations(listings, ({ one, many }) => ({
  vendor: one(vendorProfiles, {
    fields: [listings.vendorId],
    references: [vendorProfiles.id],
  }),
  orders: many(orders),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  listing: one(listings, {
    fields: [orders.listingId],
    references: [listings.id],
  }),
  consumer: one(users, {
    fields: [orders.consumerId],
    references: [users.id],
  }),
}));
