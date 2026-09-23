"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { orders, reviews } from "@/db/schema";
import { auth } from "@/lib/auth";

export async function submitReviewAction(
  _prevState: { error: string } | null,
  formData: FormData,
): Promise<{ error: string } | null> {
  const session = await auth();
  if (!session?.user || session.user.role !== "CONSUMER") {
    return { error: "Only consumer accounts can leave reviews" };
  }

  const orderId = String(formData.get("orderId") ?? "");
  const rating = Number(formData.get("rating"));
  const comment = String(formData.get("comment") ?? "").trim();

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: "Pick a rating from 1 to 5" };
  }

  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: { listing: true },
  });
  // Verified-purchase only: this is the actual gate, not just the UI
  // hiding the form — a review can only be filed for the requester's own
  // order, and only once it's FULFILLED (the vendor confirmed pickup).
  if (!order || order.consumerId !== session.user.id) {
    return { error: "Order not found" };
  }
  if (order.status !== "FULFILLED") {
    return { error: "You can only review an order after it's been picked up" };
  }

  try {
    await db.insert(reviews).values({
      orderId: order.id,
      vendorProfileId: order.listing.vendorId,
      consumerId: session.user.id,
      rating,
      comment: comment || null,
    });
  } catch {
    // orderId is unique — this is the one-review-per-order guard at the
    // DB level, hit if two submissions race (e.g. a double-click).
    return { error: "You've already reviewed this order" };
  }

  revalidatePath("/orders");
  revalidatePath(`/listings/${order.listingId}`);
  return null;
}
