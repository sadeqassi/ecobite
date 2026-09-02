import Stripe from "stripe";

// Lazily constructed so the app can boot (e.g. to browse listings) even
// before Stripe keys are configured in .env — only checkout/webhook
// routes actually need this, and they'll throw a clear error if it's
// missing rather than crashing the whole server on import.
let _stripe: Stripe | null = null;

export function getStripe() {
  if (_stripe) return _stripe;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error(
      "STRIPE_SECRET_KEY is not set — add your Stripe test secret key to .env",
    );
  }
  _stripe = new Stripe(key);
  return _stripe;
}
