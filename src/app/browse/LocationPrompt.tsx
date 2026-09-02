"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

const RADIUS_OPTIONS = [1, 3, 5, 10];

export default function LocationPrompt({
  hasLocation,
}: {
  hasLocation: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const radius = Number(searchParams.get("radius") ?? "5");

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation isn't supported in this browser");
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const params = new URLSearchParams(searchParams);
        params.set("lat", String(pos.coords.latitude));
        params.set("lng", String(pos.coords.longitude));
        params.set("radius", String(radius));
        router.push(`/browse?${params.toString()}`);
        setLocating(false);
      },
      (err) => {
        setError(err.message || "Couldn't get your location");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function setRadius(next: number) {
    const params = new URLSearchParams(searchParams);
    params.set("radius", String(next));
    router.push(`/browse?${params.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md bg-neutral-50 p-4">
      <button
        onClick={useMyLocation}
        disabled={locating}
        className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {locating
          ? "Locating…"
          : hasLocation
            ? "Update my location"
            : "Use my current location"}
      </button>

      {hasLocation && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-neutral-600">Within</span>
          {RADIUS_OPTIONS.map((mi) => (
            <button
              key={mi}
              onClick={() => setRadius(mi)}
              className={`rounded-full px-3 py-1 ${
                radius === mi
                  ? "bg-green-700 text-white"
                  : "bg-white text-neutral-600 ring-1 ring-neutral-300"
              }`}
            >
              {mi} mi
            </button>
          ))}
        </div>
      )}

      {error && <p className="w-full text-sm text-red-600">{error}</p>}
    </div>
  );
}
