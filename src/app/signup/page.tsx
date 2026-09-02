"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signupAction } from "@/lib/actions/auth";

export default function SignupPage() {
  const [state, formAction, pending] = useActionState(signupAction, null);
  const [role, setRole] = useState<"CONSUMER" | "VENDOR">("CONSUMER");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  );
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocationError("Geolocation isn't supported in this browser");
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        setLocationError(err.message || "Couldn't get your location");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold text-neutral-900">
        Create an account
      </h1>
      <p className="mt-1 text-sm text-neutral-500">
        Already have one?{" "}
        <Link href="/login" className="text-green-700 underline">
          Log in
        </Link>
      </p>

      <form action={formAction} className="mt-8 flex flex-col gap-4">
        <fieldset className="flex gap-2 rounded-md border border-neutral-300 p-1">
          <legend className="sr-only">Account type</legend>
          {(["CONSUMER", "VENDOR"] as const).map((r) => (
            <label
              key={r}
              className={`flex-1 cursor-pointer rounded px-3 py-2 text-center text-sm font-medium ${
                role === r
                  ? "bg-green-700 text-white"
                  : "text-neutral-600"
              }`}
            >
              <input
                type="radio"
                name="role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
                className="sr-only"
              />
              {r === "CONSUMER" ? "I'm shopping" : "I'm a vendor"}
            </label>
          ))}
        </fieldset>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700">Name</span>
          <input
            name="name"
            required
            className="rounded-md border border-neutral-300 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700">Email</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-md border border-neutral-300 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700">
            Password
          </span>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="rounded-md border border-neutral-300 px-3 py-2"
          />
        </label>

        {role === "VENDOR" && (
          <div className="flex flex-col gap-4 rounded-md bg-neutral-50 p-4">
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-neutral-700">
                Business name
              </span>
              <input
                name="businessName"
                required={role === "VENDOR"}
                className="rounded-md border border-neutral-300 px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-medium text-neutral-700">
                Business address
              </span>
              <input
                name="address"
                required={role === "VENDOR"}
                placeholder="123 Main St, Springfield"
                className="rounded-md border border-neutral-300 px-3 py-2"
              />
            </label>

            <div>
              <button
                type="button"
                onClick={useMyLocation}
                disabled={locating}
                className="rounded-md border border-green-700 px-3 py-1.5 text-sm font-medium text-green-700 disabled:opacity-60"
              >
                {locating ? "Locating…" : "Use my current location"}
              </button>
              {coords && (
                <p className="mt-1 text-xs text-neutral-500">
                  Location set: {coords.lat.toFixed(4)},{" "}
                  {coords.lng.toFixed(4)}
                </p>
              )}
              {locationError && (
                <p className="mt-1 text-xs text-red-600">{locationError}</p>
              )}
              <p className="mt-1 text-xs text-neutral-400">
                Consumers search by distance from this point, so set it to
                the pickup location — not wherever you happen to be signing
                up from.
              </p>
            </div>
            <input type="hidden" name="lat" value={coords?.lat ?? ""} />
            <input type="hidden" name="lng" value={coords?.lng ?? ""} />
          </div>
        )}

        {state?.error && (
          <p className="text-sm text-red-600" role="alert">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-2 rounded-md bg-green-700 px-4 py-2 font-medium text-white disabled:opacity-60"
        >
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>
    </div>
  );
}
