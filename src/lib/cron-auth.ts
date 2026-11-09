import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Auth for scheduled-job routes (/api/cron/*). They're plain HTTP endpoints
 * so any scheduler can call them — Vercel Cron today, system cron or a
 * scheduler on our own server later — and every caller must send
 * `Authorization: Bearer $CRON_SECRET`. (Vercel Cron does this
 * automatically when the CRON_SECRET env var is set on the project.)
 *
 * Fails closed: if CRON_SECRET isn't configured, every request is refused.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] CRON_SECRET is not set: refusing all cron requests.");
    return false;
  }

  const header = request.headers.get("authorization") ?? "";
  const prefix = "Bearer ";
  if (!header.startsWith(prefix)) return false;

  // Hash both sides so the comparison is constant-time and length-safe
  // (timingSafeEqual throws on buffers of different lengths).
  const given = createHash("sha256").update(header.slice(prefix.length)).digest();
  const expected = createHash("sha256").update(secret).digest();
  return timingSafeEqual(given, expected);
}
