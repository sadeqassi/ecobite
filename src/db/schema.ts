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
  check,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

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

// --- Reviews --------------------------------------------------------------
// Verified-purchase only: a review requires a FULFILLED order (the
// consumer actually picked up), and orderId is unique — one review per
// order, not per vendor, so there's no way to leave a second review for
// the same pickup. Vendors can't delete reviews; only an admin can hide
// one (status), which keeps the history rather than losing it.

export const REVIEW_STATUSES = ["PUBLISHED", "HIDDEN"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const reviews = pgTable("reviews", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  orderId: text("order_id")
    .notNull()
    .unique()
    .references(() => orders.id, { onDelete: "cascade" }),
  // Denormalized from the order at write time (same pattern as
  // listings.lat/lng from vendor_profiles) so "show this vendor's
  // reviews" never needs to join through orders + listings.
  vendorProfileId: text("vendor_profile_id")
    .notNull()
    .references(() => vendorProfiles.id, { onDelete: "cascade" }),
  consumerId: text("consumer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  status: text("status", { enum: REVIEW_STATUSES })
    .notNull()
    .default("PUBLISHED"),
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
}, (table) => [
  index("reviews_vendor_profile_id_idx").on(table.vendorProfileId),
  check("reviews_rating_range", sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
]);

// --- Disputes ---------------------------------------------------------------
// Filed by the consumer against their own order — a no-show, wrong items,
// or a vendor that was closed at pickup time. Resolved by an admin, never
// by the vendor, and never by silently rewriting order.status.

export const DISPUTE_REASONS = [
  "NO_SHOW",
  "WRONG_ITEMS",
  "VENDOR_CLOSED",
  "OTHER",
] as const;
export type DisputeReason = (typeof DISPUTE_REASONS)[number];

export const DISPUTE_STATUSES = ["OPEN", "RESOLVED", "DISMISSED"] as const;
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];

export const disputes = pgTable("disputes", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  consumerId: text("consumer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason", { enum: DISPUTE_REASONS }).notNull(),
  description: text("description").notNull(),
  status: text("status", { enum: DISPUTE_STATUSES }).notNull().default("OPEN"),
  // Set by whichever admin resolves or dismisses it — shown back to the
  // consumer, same pattern as a rejected vendor verification note.
  resolutionNote: text("resolution_note"),
  resolvedAt: timestamp("resolved_at", { mode: "date" }),
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
}, (table) => [
  index("disputes_order_id_idx").on(table.orderId),
  index("disputes_status_idx").on(table.status),
]);

// --- Notification log -------------------------------------------------------
// One row per email attempt. Doubles as the dedupe key for pickup
// reminders (never send a second reminder for the same order) and as an
// honest audit trail when no email provider is configured yet — see
// src/lib/email.ts.

export const NOTIFICATION_KINDS = [
  "ORDER_PAID",
  "PICKUP_REMINDER",
  "PAYOUT_COMPLETED",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_STATUSES = [
  "SENT",
  "SKIPPED_NO_PROVIDER",
  "FAILED",
] as const;
export type NotificationLogStatus = (typeof NOTIFICATION_STATUSES)[number];

export const notificationLog = pgTable("notification_log", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  orderId: text("order_id").references(() => orders.id, {
    onDelete: "set null",
  }),
  recipientEmail: text("recipient_email").notNull(),
  kind: text("kind", { enum: NOTIFICATION_KINDS }).notNull(),
  status: text("status", { enum: NOTIFICATION_STATUSES }).notNull(),
  createdAt: timestamp("created_at", { mode: "date" })
    .notNull()
    .defaultNow(),
}, (table) => [
  index("notification_log_order_id_kind_idx").on(table.orderId, table.kind),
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
    reviews: many(reviews),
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

export const ordersRelations = relations(orders, ({ one, many }) => ({
  listing: one(listings, {
    fields: [orders.listingId],
    references: [listings.id],
  }),
  consumer: one(users, {
    fields: [orders.consumerId],
    references: [users.id],
  }),
  review: one(reviews, {
    fields: [orders.id],
    references: [reviews.orderId],
  }),
  disputes: many(disputes),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  order: one(orders, {
    fields: [reviews.orderId],
    references: [orders.id],
  }),
  vendorProfile: one(vendorProfiles, {
    fields: [reviews.vendorProfileId],
    references: [vendorProfiles.id],
  }),
  consumer: one(users, {
    fields: [reviews.consumerId],
    references: [users.id],
  }),
}));

export const disputesRelations = relations(disputes, ({ one }) => ({
  order: one(orders, {
    fields: [disputes.orderId],
    references: [orders.id],
  }),
  consumer: one(users, {
    fields: [disputes.consumerId],
    references: [users.id],
  }),
}));
