import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { auth } from "@/lib/auth";
import { formatCents, formatWindow } from "@/lib/format";
import { cancelListingAction } from "@/lib/actions/listings";
import { markOrderFulfilledAction } from "@/lib/actions/fulfillment";

export default async function VendorDashboard() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "VENDOR") redirect("/browse");

  const profile = await db.query.vendorProfiles.findFirst({
    where: (vp, { eq }) => eq(vp.userId, session.user.id),
  });
  if (!profile) redirect("/login");

  const vendorListings = await db.query.listings.findMany({
    where: (l, { eq }) => eq(l.vendorId, profile.id),
    orderBy: (l, { desc }) => [desc(l.createdAt)],
  });

  const listingIds = vendorListings.map((l) => l.id);
  const paidOrders = listingIds.length
    ? await db.query.orders.findMany({
        where: (o, { and, inArray, eq }) =>
          and(inArray(o.listingId, listingIds), eq(o.status, "PAID")),
        with: { listing: true, consumer: true },
        orderBy: (o, { asc }) => [asc(o.createdAt)],
      })
    : [];

  const totalRevenueCents = paidOrders.reduce(
    (sum, o) => sum + (o.amountCents - o.commissionCents),
    0,
  );
  const totalRescuedUnits = paidOrders.reduce((sum, o) => sum + o.quantity, 0);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">
            {profile.businessName}
          </h1>
          <p className="text-sm text-neutral-500">{profile.address}</p>
          <Link
            href="/vendor/verification"
            className="mt-1 inline-block text-xs font-medium text-neutral-500 underline"
          >
            Verification: {verificationStatusLabels[profile.verificationStatus]}
          </Link>
        </div>
        <Link
          href="/vendor/listings/new"
          className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white"
        >
          New listing
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-4">
        <StatCard label="Active listings" value={String(vendorListings.filter((l) => l.status === "ACTIVE").length)} />
        <StatCard label="Items rescued" value={String(totalRescuedUnits)} />
        <StatCard label="Revenue (after fee)" value={formatCents(totalRevenueCents)} />
      </div>

      {paidOrders.length > 0 && (
        <>
          <h2 className="mt-10 text-lg font-medium text-neutral-900">
            Awaiting pickup
          </h2>
          <ul className="mt-4 flex flex-col gap-3">
            {paidOrders.map((order) => (
              <li
                key={order.id}
                className="flex items-center justify-between rounded-md border border-neutral-200 p-4"
              >
                <div>
                  <p className="font-medium text-neutral-900">{order.listing.title}</p>
                  <p className="text-sm text-neutral-500">
                    {order.consumer.email} · {order.quantity}× ·{" "}
                    {formatWindow(order.listing.pickupStart, order.listing.pickupEnd)}
                  </p>
                </div>
                <form
                  action={async () => {
                    "use server";
                    await markOrderFulfilledAction(order.id);
                  }}
                >
                  <button className="rounded-md border border-green-700 px-3 py-1.5 text-sm font-medium text-green-700">
                    Mark picked up
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="mt-10 text-lg font-medium text-neutral-900">
        Your listings
      </h2>
      {vendorListings.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">
          No listings yet.{" "}
          <Link href="/vendor/listings/new" className="text-green-700 underline">
            Create your first one
          </Link>
          .
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {vendorListings.map((listing) => (
            <li
              key={listing.id}
              className="flex items-center justify-between rounded-md border border-neutral-200 p-4"
            >
              <div>
                <p className="font-medium text-neutral-900">{listing.title}</p>
                <p className="text-sm text-neutral-500">
                  {formatCents(listing.discountedPriceCents)}{" "}
                  <span className="line-through text-neutral-400">
                    {formatCents(listing.originalPriceCents)}
                  </span>{" "}
                  · {listing.quantityAvailable}/{listing.quantityTotal} left ·{" "}
                  {formatWindow(listing.pickupStart, listing.pickupEnd)}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[listing.status]}`}
                >
                  {listing.status}
                </span>
                {listing.status === "ACTIVE" && (
                  <form
                    action={async () => {
                      "use server";
                      await cancelListingAction(listing.id);
                    }}
                  >
                    <button className="text-sm text-red-600 underline">
                      Cancel
                    </button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const verificationStatusLabels: Record<string, string> = {
  UNSUBMITTED: "not submitted",
  PENDING: "pending review",
  APPROVED: "verified ✓",
  REJECTED: "needs changes",
};

const statusStyles: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-800",
  SOLD_OUT: "bg-amber-100 text-amber-800",
  EXPIRED: "bg-neutral-100 text-neutral-600",
  CANCELLED: "bg-neutral-100 text-neutral-500",
};

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-neutral-200 p-4">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-neutral-900">{value}</p>
    </div>
  );
}
