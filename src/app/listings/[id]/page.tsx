import { notFound } from "next/navigation";
import { db } from "@/db";
import { auth } from "@/lib/auth";
import { formatCents, formatWindow } from "@/lib/format";
import BuyForm from "./BuyForm";

export default async function ListingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
}) {
  const { id } = await params;
  const { status } = await searchParams;
  const session = await auth();

  const listing = await db.query.listings.findFirst({
    where: (l, { eq }) => eq(l.id, id),
    with: { vendor: true },
  });
  if (!listing) notFound();

  const vendorReviews = await db.query.reviews.findMany({
    where: (r, { and, eq }) =>
      and(eq(r.vendorProfileId, listing.vendorId), eq(r.status, "PUBLISHED")),
    orderBy: (r, { desc }) => [desc(r.createdAt)],
  });
  const avgRating =
    vendorReviews.length > 0
      ? vendorReviews.reduce((sum, r) => sum + r.rating, 0) / vendorReviews.length
      : null;
  const recentReviews = vendorReviews.slice(0, 5);

  const canBuy =
    listing.status === "ACTIVE" &&
    listing.quantityAvailable > 0 &&
    (!session?.user || session.user.role === "CONSUMER");

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      {status === "success" && (
        <div className="mb-6 rounded-md bg-green-50 p-4 text-sm text-green-800">
          Order placed — pick it up at {listing.vendor.businessName} during
          the window below. (Payment confirmation arrives via webhook and
          may take a few seconds in test mode.)
        </div>
      )}
      {status === "cancelled" && (
        <div className="mb-6 rounded-md bg-amber-50 p-4 text-sm text-amber-800">
          Checkout was cancelled — nothing was charged.
        </div>
      )}

      <h1 className="text-2xl font-semibold text-neutral-900">
        {listing.title}
      </h1>
      <p className="mt-1 text-sm text-neutral-500">
        {listing.vendor.businessName} · {listing.vendor.address}
        {avgRating !== null && (
          <>
            {" "}
            · ★ {avgRating.toFixed(1)} ({vendorReviews.length})
          </>
        )}
      </p>

      {listing.description && (
        <p className="mt-4 text-neutral-700">{listing.description}</p>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-4 rounded-md border border-neutral-200 p-4 text-sm">
        <div>
          <dt className="text-neutral-500">Price</dt>
          <dd className="font-medium text-neutral-900">
            {formatCents(listing.discountedPriceCents)}{" "}
            <span className="text-neutral-400 line-through">
              {formatCents(listing.originalPriceCents)}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-neutral-500">Available</dt>
          <dd className="font-medium text-neutral-900">
            {listing.quantityAvailable} of {listing.quantityTotal}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-neutral-500">Pickup window</dt>
          <dd className="font-medium text-neutral-900">
            {formatWindow(listing.pickupStart, listing.pickupEnd)}
          </dd>
        </div>
      </dl>

      {canBuy ? (
        <BuyForm
          listingId={listing.id}
          quantityAvailable={listing.quantityAvailable}
        />
      ) : (
        <p className="mt-6 text-sm text-neutral-500">
          {listing.status !== "ACTIVE" || listing.quantityAvailable === 0
            ? "This listing is no longer available."
            : "Log in with a consumer account to buy this listing."}
        </p>
      )}

      {recentReviews.length > 0 && (
        <div className="mt-10">
          <h2 className="text-lg font-medium text-neutral-900">Reviews</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {recentReviews.map((review) => (
              <li key={review.id} className="rounded-md border border-neutral-200 p-3">
                <p className="text-sm font-medium text-amber-600">
                  {"★".repeat(review.rating)}
                  {"☆".repeat(5 - review.rating)}
                </p>
                {review.comment && (
                  <p className="mt-1 text-sm text-neutral-700">{review.comment}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
