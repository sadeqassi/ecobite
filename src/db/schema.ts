import {
  pgTable,
  text,
  integer,
  real,
  boolean,
  timestamp,
  index,
  jsonb,
  customType,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// bytea — the verification documents are stored directly in Postgres
// rather than a third-party object store, which is why this whole feature
// needs zero new provisioning/env vars. Fine at pilot scale (a license and
// a cert per vendor, size-capped at upload time in the server action).
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

// --- Users -------------------------------------------------------------

export const ROLES = ["CONSUMER", "VENDOR", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ROLES }).notNull(),
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

// --- Vendor profiles -----------------------------------------------------
// One per VENDOR user. Holds the business location used for geolocation
// search and the food-safety verification fields from FR-05.

export const VENDOR_VERIFICATION_STATUSES = [
  "UNSUBMITTED",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;
export type VendorVerificationStatus =
  (typeof VENDOR_VERIFICATION_STATUSES)[number];

export const vendorProfiles = pgTable("vendor_profiles", {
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
  // `verified` is the simple flag the rest of the app reads (e.g. a future
  // "verified" badge). `verificationStatus` is the workflow state behind
  // it — the two are kept in sync by the admin approve/reject actions
  // rather than one being derived from the other at read time.
  verified: boolean("verified").notNull().default(false),
  verificationStatus: text("verification_status", {
    enum: VENDOR_VERIFICATION_STATUSES,
  })
    .notNull()
    .default("UNSUBMITTED"),
  // Set by an admin on reject, shown back to the vendor so they know what
  // to fix before resubmitting. Cleared on every new submission.
  verificationNote: text("verification_note"),
  verificationReviewedAt: timestamp("verification_reviewed_at", {
    mode: "date",
  }),
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
});

// --- Listings ------------------------------------------------------------

export const LISTING_STATUSES = [
  "ACTIVE",
  "SOLD_OUT",
  "EXPIRED",
  "CANCELLED",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const listings = pgTable("listings", {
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
  pickupStart: timestamp("pickup_start", { mode: "date" }).notNull(),
  pickupEnd: timestamp("pickup_end", { mode: "date" }).notNull(),
  // Denormalized from the vendor profile at creation time so a listing
  // query never needs to join vendor_profiles just to filter by distance.
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  status: text("status", { enum: LISTING_STATUSES })
    .notNull()
    .default("ACTIVE"),
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
}, (table) => [
  // Covers the browse-by-location query (bounding box + only ACTIVE
  // listings) — without this every browse was a sequential scan.
  index("listings_lat_lng_status_idx").on(table.lat, table.lng, table.status),
  // A vendor's own listings page filters on vendorId alone.
  index("listings_vendor_id_idx").on(table.vendorId),
]);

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

export const orders = pgTable("orders", {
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
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
}, (table) => [
  // A listing's order history and a consumer's order history are each
  // queried independently, so these are separate single-column indexes
  // rather than one composite that would only serve one direction well.
  index("orders_listing_id_idx").on(table.listingId),
  index("orders_consumer_id_idx").on(table.consumerId),
]);

// --- Payment events -----------------------------------------------------
// Raw, append-only log of every Stripe webhook delivery received. The
// webhook handler is already idempotent via order.status guards — this
// table isn't what makes it safe, it's what makes it debuggable: a place
// to audit or replay from if an order ever ends up in an unexpected state,
// without needing to go spelunking in the Stripe dashboard.

export const paymentEvents = pgTable("payment_events", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  // Stripe's own event id (evt_...) — unique, so a duplicate webhook
  // delivery (Stripe retries on a non-2xx response) is a harmless no-op
  // insert conflict rather than a second row.
  stripeEventId: text("stripe_event_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  orderId: text("order_id").references(() => orders.id, {
    onDelete: "set null",
  }),
  // The full event payload, as Stripe sent it — this is the audit trail;
  // everything else on this row is just an indexed shortcut into it.
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
}, (table) => [
  index("payment_events_order_id_idx").on(table.orderId),
]);

// --- Vendor verification documents ---------------------------------------
// Uploaded at submission time, reviewed by an admin on the verification
// queue. Not in /public and not served by a static path — every read goes
// through a short-lived signed URL (see src/lib/document-signing.ts) so a
// license or cert is only ever reachable via a freshly-issued, expiring
// link, never a guessable or permanent one.

export const VENDOR_DOCUMENT_KINDS = [
  "BUSINESS_LICENSE",
  "FOOD_HANDLER_CERT",
] as const;
export type VendorDocumentKind = (typeof VENDOR_DOCUMENT_KINDS)[number];

export const vendorDocuments = pgTable("vendor_documents", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  vendorProfileId: text("vendor_profile_id")
    .notNull()
    .references(() => vendorProfiles.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: VENDOR_DOCUMENT_KINDS }).notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  data: bytea("data").notNull(),
  uploadedAt: timestamp("uploaded_at", { mode: "date" })
    .notNull()
    .defaultNow(),
}, (table) => [
  index("vendor_documents_vendor_profile_id_idx").on(table.vendorProfileId),
]);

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
    documents: many(vendorDocuments),
  }),
);

export const vendorDocumentsRelations = relations(
  vendorDocuments,
  ({ one }) => ({
    vendorProfile: one(vendorProfiles, {
      fields: [vendorDocuments.vendorProfileId],
      references: [vendorProfiles.id],
    }),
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
