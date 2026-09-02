const EARTH_RADIUS_MILES = 3958.8;

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

/** Great-circle distance between two lat/lng points, in miles. */
export function haversineMiles(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(h));
}

/**
 * A cheap bounding box around a point for a given radius, in miles. Use
 * this to pre-filter rows in SQL (indexable range scan on lat/lng) before
 * computing exact haversine distance in JS — avoids a full table scan as
 * listings grow, without needing a geospatial DB extension for the MVP.
 */
export function boundingBox(center: { lat: number; lng: number }, radiusMiles: number) {
  const latDelta = radiusMiles / 69; // ~69 miles per degree latitude
  const lngDelta =
    radiusMiles / (69 * Math.cos(toRad(center.lat)) || 1);

  return {
    minLat: center.lat - latDelta,
    maxLat: center.lat + latDelta,
    minLng: center.lng - lngDelta,
    maxLng: center.lng + lngDelta,
  };
}
