import { and, eq } from "drizzle-orm";
import Stripe from "stripe";
import { db } from "@/db";
import { orders, paymentEvents } from "@/db/schema";
import { getStripe } from "@/lib/stripe";
import { releaseOrderReservation } from "@/lib/inventory";
import { sendOrderPaidEmail } from "@/lib/email";
import { formatWindow } from "@/lib/format";

// Stripe webhooks must be verified with the *raw* request body — do not
// call request.json() here, the signature check needs the exact bytes
// Stripe sent.
export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    return Response.json(
      { error: "Webhook not configured" },
      { status: 400 },
    );
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      signature,
      webhookSecret,
    );
  } catch (err) {
    console.error("Stripe webhook signature verification failed", err);
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const orderId = session.metadata?.orderId;

  // Log every delivery before acting on it — this is the audit/replay
  // trail, separate from (and not a substitute for) the idempotency
  // guards below. stripeEventId is unique, so a retried delivery for an
  // event we've already logged is a harmless no-op insert.
  await db
    .insert(paymentEvents)
    .values({
      stripeEventId: event.id,
      eventType: event.type,
      orderId: orderId ?? null,
      payload: event as unknown as Record<string, unknown>,
    })
    .onConflictDoNothing({ target: paymentEvents.stripeEventId });

  if (event.type === "checkout.session.completed" && orderId) {
    await markOrderPaid(orderId);
  } else if (event.type === "checkout.session.expired" && orderId) {
    // A checkout that never completed (abandoned, or the consumer just
    // never came back) — give the reserved stock back rather than
    // stranding it as permanently sold. Requires this event type to be
    // subscribed on the webhook endpoint in the Stripe dashboard, in
    // addition to checkout.session.completed.
    await releaseOrderReservation(orderId);
  }

  return Response.json({ received: true });
}

async function markOrderPaid(orderId: string) {
  // Idempotent: Stripe retries webhook deliveries, so a repeat delivery
  // for an already-settled order is a no-op, not an error. Inventory was
  // already reserved atomically at checkout time (see
  // src/lib/inventory.ts), so paying just flips the order's own status —
  // there's no listing math to redo here, and nothing to race on.
  const [updated] = await db
    .update(orders)
    .set({ status: "PAID" })
    .where(and(eq(orders.id, orderId), eq(orders.status, "PENDING")))
    .returning();

  // Only the delivery that actually flipped PENDING -> PAID sends the
  // email — a retried delivery for an order already marked PAID hits the
  // WHERE guard above, `updated` is undefined, and nothing double-sends.
  if (!updated) return;

  const full = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: {
      consumer: true,
      listing: { with: { vendor: true } },
    },
  });
  if (!full) return;

  await sendOrderPaidEmail({
    to: full.consumer.email,
    orderId: full.id,
    listingTitle: full.listing.title,
    vendorName: full.listing.vendor.businessName,
    vendorAddress: full.listing.vendor.address,
    pickupWindow: formatWindow(full.listing.pickupStart, full.listing.pickupEnd),
  });
}
