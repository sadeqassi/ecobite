"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { orders, disputes, DISPUTE_REASONS } from "@/db/schema";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";

export async function fileDisputeAction(
  _prevState: { error: string } | null,
  formData: FormData,
): Promise<{ error: string } | null> {
  const session = await auth();
  if (!session?.user || session.user.role !== "CONSUMER") {
    return { error: "Only consumer accounts can file a dispute" };
  }

  const orderId = String(formData.get("orderId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const description = String(formData.get("description") ?? "").trim();

  if (!DISPUTE_REASONS.includes(reason as (typeof DISPUTE_REASONS)[number])) {
    return { error: "Pick a reason" };
  }
  if (!description) {
    return { error: "Describe what happened" };
  }

  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: { disputes: true },
  });
  if (!order || order.consumerId !== session.user.id) {
    return { error: "Order not found" };
  }
  // A dispute makes sense once money has moved — PAID (a no-show or a
  // closed vendor can only be known after the pickup window passed
  // without a FULFILLED) or FULFILLED (wrong items). A still-PENDING or
  // already-CANCELLED order has nothing to dispute.
  if (order.status !== "PAID" && order.status !== "FULFILLED") {
    return { error: "This order isn't eligible for a dispute" };
  }
  if (order.disputes.some((d) => d.status === "OPEN")) {
    return { error: "There's already an open dispute for this order" };
  }

  await db.insert(disputes).values({
    orderId: order.id,
    consumerId: session.user.id,
    reason: reason as (typeof DISPUTE_REASONS)[number],
    description,
  });

  revalidatePath("/orders");
  return null;
}

export async function resolveDisputeAction(
  disputeId: string,
  outcome: "RESOLVED" | "DISMISSED",
  formData: FormData,
) {
  await requireAdmin();

  const note = String(formData.get("note") ?? "").trim();
  if (!note) return;

  await db
    .update(disputes)
    .set({
      status: outcome,
      resolutionNote: note,
      resolvedAt: new Date(),
    })
    .where(and(eq(disputes.id, disputeId), eq(disputes.status, "OPEN")));

  revalidatePath("/admin/disputes");
}
