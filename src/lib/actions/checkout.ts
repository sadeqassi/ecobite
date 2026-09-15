"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { listings, orders, PLATFORM_COMMISSION_RATE } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getStripe } from "@/lib/stripe";
import { reserveListingStock, releaseOrderReservation } from "@/lib/inventory";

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

  // The check above is just a fast, friendly error for the common case —
  // it reads quantityAvailable and then this reservation writes it, which
  // is exactly the gap two concurrent buyers could both slip through. This
  // atomic UPDATE (see reserveListingStock) is what actually prevents
  // that: it only succeeds against a row that still has enough at write
  // time, so at most one concurrent buyer can reserve the last unit.
  const reserved = await reserveListingStock(listing.id, quantity);
  if (!reserved) {
    return {
      error: "Someone just bought the last of this — try a smaller quantity",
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

  let checkoutSession: Awaited<
    ReturnType<typeof stripe.checkout.sessions.create>
  >;
  try {
    checkoutSession = await stripe.checkout.sessions.create({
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
  } catch (err) {
    // We'd already reserved the stock above — give it back rather than
    // stranding it as sold when Stripe itself couldn't start a session.
    await releaseOrderReservation(order.id);
    console.error("Stripe checkout session creation failed", err);
    return { error: "Couldn't start checkout — try again" };
  }

  await db
    .update(orders)
    .set({ stripeSessionId: checkoutSession.id })
    .where(eq(orders.id, order.id));

  if (!checkoutSession.url) {
    await releaseOrderReservation(order.id);
    return { error: "Couldn't start checkout — try again" };
  }
  // Deliberately outside the try/catch above — redirect() throws a
  // special Next.js control-flow error that must propagate, not get
  // caught and treated as a failure that releases the reservation.
  redirect(checkoutSession.url);
}
