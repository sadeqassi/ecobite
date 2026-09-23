"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { requireVendorProfile } from "@/lib/vendor";

/**
 * Vendor confirms a consumer actually picked up their order. This is the
 * transition that unlocks a verified-purchase review, and its absence is
 * also how a "no-show" dispute reads: PAID, pickup window closed, never
 * marked FULFILLED.
 */
export async function markOrderFulfilledAction(orderId: string) {
  const profile = await requireVendorProfile();

  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: { listing: true },
  });
  if (!order || order.listing.vendorId !== profile.id) {
    throw new Error("Order not found");
  }

  await db
    .update(orders)
    .set({ status: "FULFILLED" })
    .where(and(eq(orders.id, orderId), eq(orders.status, "PAID")));

  revalidatePath("/vendor");
}
