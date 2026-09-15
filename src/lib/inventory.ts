import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { listings, orders } from "@/db/schema";

/**
 * Atomically reserve `quantity` units of a listing for checkout.
 *
 * This is a single conditional UPDATE — quantityAvailable only decrements
 * if the row *still* has enough at write time — not a SELECT-then-UPDATE.
 * That's the actual fix for the race where two consumers can both pass an
 * availability check for the last unit and both go on to pay: with this
 * guard, only one UPDATE can affect a row for the last unit; the other
 * returns nothing and the caller treats it as "sold out."
 *
 * Returns the updated listing row on success, or null if there wasn't
 * enough available (someone else won the race, or it's no longer ACTIVE).
 */
export async function reserveListingStock(listingId: string, quantity: number) {
  const [reserved] = await db
    .update(listings)
    .set({
      quantityAvailable: sql`${listings.quantityAvailable} - ${quantity}`,
      // Flip to SOLD_OUT in the same statement when this reservation
      // empties it, rather than a second write that could race with
      // another reservation landing in between.
      status: sql`CASE WHEN ${listings.quantityAvailable} - ${quantity} <= 0 THEN 'SOLD_OUT' ELSE ${listings.status} END`,
    })
    .where(
      and(
        eq(listings.id, listingId),
        eq(listings.status, "ACTIVE"),
        gte(listings.quantityAvailable, quantity),
      ),
    )
    .returning();

  return reserved ?? null;
}

/**
 * Give reserved stock back for an order that never got paid — the Stripe
 * Checkout Session expired (default: 24h unpaid) or session creation
 * itself failed after we'd already reserved. Only acts on orders still
 * PENDING, and the order-status UPDATE's WHERE clause guards against
 * double-releasing the same order if this ever runs twice concurrently
 * (e.g. a duplicate webhook delivery).
 */
export async function releaseOrderReservation(orderId: string) {
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
  });
  if (!order || order.status !== "PENDING") return;

  await db.transaction(async (tx) => {
    const released = await tx
      .update(orders)
      .set({ status: "CANCELLED" })
      .where(and(eq(orders.id, orderId), eq(orders.status, "PENDING")))
      .returning();
    if (released.length === 0) return; // already released/settled elsewhere

    await tx
      .update(listings)
      .set({
        quantityAvailable: sql`${listings.quantityAvailable} + ${order.quantity}`,
        status: sql`CASE WHEN ${listings.status} = 'SOLD_OUT' THEN 'ACTIVE' ELSE ${listings.status} END`,
      })
      .where(eq(listings.id, order.listingId));
  });
}
