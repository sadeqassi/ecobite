import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { listings } from "@/db/schema";
import { boundingBox, haversineMiles } from "@/lib/geo";

export type NearbyListing = Awaited<
  ReturnType<typeof getNearbyListings>
>[number];

/**
 * Active listings within `radiusMiles` of the given point, nearest first.
 * Pre-filters with an indexable lat/lng bounding box in SQL, then applies
 * exact haversine distance + sort in JS — fine at MVP scale (a single
 * launch market, per BRD Section 7), revisit with a geospatial index or
 * PostGIS if/when multiple markets are live concurrently.
 */
export async function getNearbyListings(
  center: { lat: number; lng: number },
  radiusMiles: number,
) {
  const box = boundingBox(center, radiusMiles);

  const candidates = await db.query.listings.findMany({
    where: and(
      eq(listings.status, "ACTIVE"),
      gte(listings.lat, box.minLat),
      lte(listings.lat, box.maxLat),
      gte(listings.lng, box.minLng),
      lte(listings.lng, box.maxLng),
    ),
    with: {
      vendor: true,
    },
  });

  return candidates
    .map((listing) => ({
      ...listing,
      distanceMiles: haversineMiles(center, listing),
    }))
    .filter((listing) => listing.distanceMiles <= radiusMiles)
    .sort((a, b) => a.distanceMiles - b.distanceMiles);
}
