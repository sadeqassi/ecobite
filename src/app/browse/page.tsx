import Link from "next/link";
import { getNearbyListings } from "@/lib/queries";
import { formatCents, formatWindow } from "@/lib/format";
import LocationPrompt from "./LocationPrompt";

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ lat?: string; lng?: string; radius?: string }>;
}) {
  const params = await searchParams;
  const lat = params.lat ? Number(params.lat) : undefined;
  const lng = params.lng ? Number(params.lng) : undefined;
  const radius = Number(params.radius ?? "5");
  const hasLocation = lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng);

  const results = hasLocation
    ? await getNearbyListings({ lat: lat!, lng: lng! }, radius)
    : [];

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">
        Surplus near you
      </h1>
      <p className="mt-1 text-sm text-neutral-500">
        Discounted food from local vendors, before it goes to waste.
      </p>

      <div className="mt-6">
        <LocationPrompt hasLocation={hasLocation} />
      </div>

      {!hasLocation && (
        <p className="mt-8 text-sm text-neutral-500">
          Share your location to see what&apos;s nearby.
        </p>
      )}

      {hasLocation && results.length === 0 && (
        <p className="mt-8 text-sm text-neutral-500">
          Nothing listed within {radius} miles right now — try a wider
          radius, or check back soon.
        </p>
      )}

      <ul className="mt-6 flex flex-col gap-3">
        {results.map((listing) => (
          <li key={listing.id}>
            <Link
              href={`/listings/${listing.id}`}
              className="flex items-center justify-between rounded-md border border-neutral-200 p-4 hover:border-green-700"
            >
              <div>
                <p className="font-medium text-neutral-900">
                  {listing.title}
                </p>
                <p className="text-sm text-neutral-500">
                  {listing.vendor.businessName} ·{" "}
                  {listing.distanceMiles.toFixed(1)} mi ·{" "}
                  {formatWindow(listing.pickupStart, listing.pickupEnd)}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-green-700">
                  {formatCents(listing.discountedPriceCents)}
                </p>
                <p className="text-xs text-neutral-400 line-through">
                  {formatCents(listing.originalPriceCents)}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
