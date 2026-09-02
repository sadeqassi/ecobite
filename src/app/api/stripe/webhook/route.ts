import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { db } from "@/db";
import { listings, orders } from "@/db/schema";
import { getStripe } from "@/lib/stripe";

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

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.orderId;
    if (orderId) {
      await markOrderPaid(orderId);
    }
  }

  return Response.json({ received: true });
}

async function markOrderPaid(orderId: string) {
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
  });
  // Idempotent: Stripe retries webhooks, so a repeat delivery for an
  // already-settled order is a no-op, not an error.
  if (!order || order.status !== "PENDING") return;

  const listing = await db.query.listings.findFirst({
    where: eq(listings.id, order.listingId),
  });
  if (!listing) return;

  const remaining = Math.max(0, listing.quantityAvailable - order.quantity);

  // better-sqlite3 is a synchronous driver — the transaction callback must
  // not be async/await internally, or drizzle throws "Transaction function
  // cannot return a promise". (Swapping to a Postgres driver later, e.g.
  // node-postgres, uses an async callback instead — see README.)
  db.transaction((tx) => {
    tx.update(orders)
      .set({ status: "PAID" })
      .where(eq(orders.id, order.id))
      .run();

    tx.update(listings)
      .set({
        quantityAvailable: remaining,
        status: remaining === 0 ? "SOLD_OUT" : listing.status,
      })
      .where(eq(listings.id, listing.id))
      .run();
  });
}
