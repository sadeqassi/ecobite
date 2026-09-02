"use client";

import { useActionState } from "react";
import { createListingAction } from "@/lib/actions/listings";

export default function NewListingPage() {
  const [state, formAction, pending] = useActionState(
    createListingAction,
    null,
  );

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">
        New surplus listing
      </h1>
      <p className="mt-1 text-sm text-neutral-500">
        Pickup location is your registered business address.
      </p>

      <form action={formAction} className="mt-8 flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700">Title</span>
          <input
            name="title"
            required
            placeholder="Assorted pastry box"
            className="rounded-md border border-neutral-300 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700">
            Description (optional)
          </span>
          <textarea
            name="description"
            rows={3}
            className="rounded-md border border-neutral-300 px-3 py-2"
          />
        </label>

        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-700">
              Original price ($)
            </span>
            <input
              name="originalPrice"
              type="number"
              step="0.01"
              min="0.01"
              required
              className="rounded-md border border-neutral-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-700">
              Discounted price ($)
            </span>
            <input
              name="discountedPrice"
              type="number"
              step="0.01"
              min="0.01"
              required
              className="rounded-md border border-neutral-300 px-3 py-2"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700">
            Quantity available
          </span>
          <input
            name="quantityTotal"
            type="number"
            step="1"
            min="1"
            required
            className="rounded-md border border-neutral-300 px-3 py-2"
          />
        </label>

        <div className="grid grid-cols-2 gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-700">
              Pickup start
            </span>
            <input
              name="pickupStart"
              type="datetime-local"
              required
              className="rounded-md border border-neutral-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium text-neutral-700">
              Pickup end
            </span>
            <input
              name="pickupEnd"
              type="datetime-local"
              required
              className="rounded-md border border-neutral-300 px-3 py-2"
            />
          </label>
        </div>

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
          {pending ? "Publishing…" : "Publish listing"}
        </button>
      </form>
    </div>
  );
}
