"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { listings, orders, PLATFORM_COMMISSION_RATE } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";

export async function startCheckoutAction(
  _prevState: { error: string } | null,
  formData: FormData,
): Promise<{ error: string } | null> {
  const session = await auth();
  if (!session?.user) redirect(`/login`);
  if (session.user.role !== "CONSUMER") {
    return { error: "Only consumer accounts can purchase listings" };
  }

  const listingId = String(formData.get("listingId") ?? "");
  const quantity = Math.max(1, Number(formData.get("quantity") ?? 1));

  const listing = await db.query.listings.findFirst({
    where: eq(listings.id, listingId),
  });
  if (!listing || listing.status !== "ACTIVE") {
    return { error: "This listing is no longer available" };
  }
  if (quantity > listing.quantityAvailable) {
    return {
      error: `Only ${listing.quantityAvailable} left — lower the quantity`,
    };
  }

  const amountCents = listing.discountedPriceCents * quantity;
  const commissionCents = Math.round(amountCents * PLATFORM_COMMISSION_RATE);

  const [order] = await db
    .insert(orders)
    .values({
      listingId: listing.id,
      consumerId: session.user.id,
      quantity,
      amountCents,
      commissionCents,
      status: "PENDING",
    })
    .returning();

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const stripe = getStripe();

  const checkoutSession = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "usd",
          unit_amount: listing.discountedPriceCents,
          product_data: { name: listing.title },
        },
        quantity,
      },
    ],
    metadata: { orderId: order.id },
    success_url: `${appUrl}/listings/${listing.id}?order=${order.id}&status=success`,
    cancel_url: `${appUrl}/listings/${listing.id}?status=cancelled`,
  });

  await db
    .update(orders)
    .set({ stripeSessionId: checkoutSession.id })
    .where(eq(orders.id, order.id));

  if (!checkoutSession.url) {
    return { error: "Couldn't start checkout — try again" };
  }
  redirect(checkoutSession.url);
}
