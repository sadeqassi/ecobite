import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { formatCents, formatWindow } from "@/lib/format";
import ReviewForm from "./ReviewForm";
import DisputeForm from "./DisputeForm";

const statusStyles: Record<string, string> = {
  PENDING: "bg-neutral-100 text-neutral-600",
  PAID: "bg-blue-100 text-blue-800",
  FULFILLED: "bg-green-100 text-green-800",
  CANCELLED: "bg-neutral-100 text-neutral-500",
  REFUNDED: "bg-neutral-100 text-neutral-500",
};

export default async function OrdersPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "CONSUMER") redirect("/browse");

  const myOrders = await db.query.orders.findMany({
    where: (o, { eq }) => eq(o.consumerId, session.user.id),
    with: {
      listing: { with: { vendor: true } },
      review: true,
      disputes: true,
    },
    orderBy: (o, { desc }) => [desc(o.createdAt)],
  });

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">Your orders</h1>

      {myOrders.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-500">No orders yet.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {myOrders.map((order) => {
            const openDispute = order.disputes.find((d) => d.status === "OPEN");
            const decidedDispute = order.disputes.find((d) => d.status !== "OPEN");
            const canDispute =
              (order.status === "PAID" || order.status === "FULFILLED") &&
              !openDispute;

            return (
              <li key={order.id} className="rounded-md border border-neutral-200 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-neutral-900">
                      {order.listing.title}
                    </p>
                    <p className="text-sm text-neutral-500">
                      {order.listing.vendor.businessName} ·{" "}
                      {formatCents(order.amountCents)} · {order.quantity}×
                    </p>
                    <p className="text-sm text-neutral-500">
                      {formatWindow(order.listing.pickupStart, order.listing.pickupEnd)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[order.status]}`}
                  >
                    {order.status}
                  </span>
                </div>

                {order.status === "FULFILLED" && (
                  order.review ? (
                    <p className="mt-3 text-sm text-neutral-600">
                      You rated this {order.review.rating}/5
                      {order.review.comment ? ` — "${order.review.comment}"` : ""}
                    </p>
                  ) : (
                    <ReviewForm orderId={order.id} />
                  )
                )}

                {openDispute && (
                  <p className="mt-3 text-sm text-amber-700">
                    Dispute filed — pending review.
                  </p>
                )}
                {decidedDispute && (
                  <p className="mt-3 text-sm text-neutral-600">
                    Dispute {decidedDispute.status.toLowerCase()}
                    {decidedDispute.resolutionNote ? `: ${decidedDispute.resolutionNote}` : ""}
                  </p>
                )}
                {canDispute && <DisputeForm orderId={order.id} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
