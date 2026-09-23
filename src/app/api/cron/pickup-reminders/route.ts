import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { orders, listings, vendorProfiles, users, notificationLog } from "@/db/schema";
import { sendPickupReminderEmail } from "@/lib/email";
import { formatWindow } from "@/lib/format";

// Vercel Hobby plans cap cron jobs at once per day with ±59min timing
// precision (Pro allows per-minute) — see vercel.json, which runs this
// once daily. To make one daily, imprecisely-timed run still a useful
// "reminder", the lookahead window is wide (default 30h, covering "any
// pickup happening today or tomorrow morning") rather than a tight
// "next hour" window a more frequent schedule could afford. On Pro,
// tighten both the schedule and LOOKAHEAD_HOURS for a closer-to-pickup
// reminder.
const LOOKAHEAD_HOURS = Number(process.env.PICKUP_REMINDER_LOOKAHEAD_HOURS ?? 30);

// Soft auth: if CRON_SECRET is set (Vercel's own convention — it attaches
// `Authorization: Bearer $CRON_SECRET` automatically to cron-triggered
// requests when that env var exists), require it. Otherwise fall back to
// checking Vercel's cron user-agent — not tamper-proof, but keeps this
// route from needing a new required secret; setting CRON_SECRET later
// tightens this with zero code changes.
function isAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    return request.headers.get("authorization") === `Bearer ${cronSecret}`;
  }
  return (request.headers.get("user-agent") ?? "").includes("vercel-cron");
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const windowEnd = new Date(now.getTime() + LOOKAHEAD_HOURS * 60 * 60 * 1000);

  const candidates = await db
    .select({
      orderId: orders.id,
      consumerEmail: users.email,
      listingTitle: listings.title,
      vendorName: vendorProfiles.businessName,
      vendorAddress: vendorProfiles.address,
      pickupStart: listings.pickupStart,
      pickupEnd: listings.pickupEnd,
    })
    .from(orders)
    .innerJoin(listings, eq(orders.listingId, listings.id))
    .innerJoin(vendorProfiles, eq(listings.vendorId, vendorProfiles.id))
    .innerJoin(users, eq(orders.consumerId, users.id))
    .leftJoin(
      notificationLog,
      and(
        eq(notificationLog.orderId, orders.id),
        eq(notificationLog.kind, "PICKUP_REMINDER"),
      ),
    )
    .where(
      and(
        eq(orders.status, "PAID"),
        gte(listings.pickupStart, now),
        lte(listings.pickupStart, windowEnd),
        // Only ever attempted once per order, regardless of outcome — a
        // provider outage shouldn't turn into a retry storm on every
        // subsequent run.
        isNull(notificationLog.id),
      ),
    );

  for (const c of candidates) {
    await sendPickupReminderEmail({
      to: c.consumerEmail,
      orderId: c.orderId,
      listingTitle: c.listingTitle,
      vendorName: c.vendorName,
      vendorAddress: c.vendorAddress,
      pickupWindow: formatWindow(c.pickupStart, c.pickupEnd),
    });
  }

  return Response.json({ sent: candidates.length });
}
