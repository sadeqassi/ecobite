import { db } from "@/db";
import { notificationLog } from "@/db/schema";
import type { NotificationKind } from "@/db/schema";

// Deliberately no SDK dependency — Resend's HTTP API is one POST request,
// so this stays a plain fetch() rather than adding a package. If
// RESEND_API_KEY isn't set (e.g. this hasn't been provisioned yet), every
// call here degrades to a logged, recorded no-op instead of throwing —
// the rest of the app (checkout, fulfillment) never depends on email
// actually going out.
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const FROM_ADDRESS = process.env.NOTIFICATIONS_FROM_EMAIL ?? "EcoBite <onboarding@resend.dev>";

async function send(params: {
  to: string;
  subject: string;
  html: string;
  orderId: string | null;
  kind: NotificationKind;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.log(`[email] skipped (no RESEND_API_KEY) — ${params.kind} to ${params.to}`);
    await db.insert(notificationLog).values({
      orderId: params.orderId,
      recipientEmail: params.to,
      kind: params.kind,
      status: "SKIPPED_NO_PROVIDER",
    });
    return;
  }

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_ADDRESS,
        to: params.to,
        subject: params.subject,
        html: params.html,
      }),
    });
    await db.insert(notificationLog).values({
      orderId: params.orderId,
      recipientEmail: params.to,
      kind: params.kind,
      status: res.ok ? "SENT" : "FAILED",
    });
    if (!res.ok) {
      console.error(`[email] send failed (${res.status}) — ${params.kind} to ${params.to}`);
    }
  } catch (err) {
    console.error(`[email] send threw — ${params.kind} to ${params.to}`, err);
    await db.insert(notificationLog).values({
      orderId: params.orderId,
      recipientEmail: params.to,
      kind: params.kind,
      status: "FAILED",
    });
  }
}

export async function sendOrderPaidEmail(params: {
  to: string;
  orderId: string;
  listingTitle: string;
  vendorName: string;
  vendorAddress: string;
  pickupWindow: string;
}): Promise<void> {
  await send({
    to: params.to,
    orderId: params.orderId,
    kind: "ORDER_PAID",
    subject: `Order confirmed: ${params.listingTitle}`,
    html: `
      <p>Your order is confirmed.</p>
      <p><strong>${params.listingTitle}</strong><br/>
      Pick up at ${params.vendorName}, ${params.vendorAddress}<br/>
      ${params.pickupWindow}</p>
    `,
  });
}

export async function sendPickupReminderEmail(params: {
  to: string;
  orderId: string;
  listingTitle: string;
  vendorName: string;
  vendorAddress: string;
  pickupWindow: string;
}): Promise<void> {
  await send({
    to: params.to,
    orderId: params.orderId,
    kind: "PICKUP_REMINDER",
    subject: `Reminder: pick up ${params.listingTitle} soon`,
    html: `
      <p>Your pickup window is coming up.</p>
      <p><strong>${params.listingTitle}</strong><br/>
      ${params.vendorName}, ${params.vendorAddress}<br/>
      ${params.pickupWindow}</p>
    `,
  });
}

/**
 * Not called anywhere yet — real payouts don't exist until Phase 6
 * (Stripe Connect). Kept here, ready, so the payout code that eventually
 * lands there has a notification to call rather than needing to build
 * one under deadline.
 */
export async function sendPayoutCompletedEmail(params: {
  to: string;
  orderId: string | null;
  amountFormatted: string;
}): Promise<void> {
  await send({
    to: params.to,
    orderId: params.orderId,
    kind: "PAYOUT_COMPLETED",
    subject: `Payout sent: ${params.amountFormatted}`,
    html: `<p>A payout of <strong>${params.amountFormatted}</strong> has been sent to your account.</p>`,
  });
}
