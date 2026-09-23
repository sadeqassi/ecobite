"use client";

import { useActionState, useState } from "react";
import { submitReviewAction } from "@/lib/actions/reviews";

export default function ReviewForm({ orderId }: { orderId: string }) {
  const [state, formAction, pending] = useActionState(submitReviewAction, null);
  const [rating, setRating] = useState(5);

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-2 rounded-md bg-neutral-50 p-3">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className={`text-lg ${n <= rating ? "text-amber-500" : "text-neutral-300"}`}
          >
            ★
          </button>
        ))}
        <input type="hidden" name="rating" value={rating} />
      </div>
      <textarea
        name="comment"
        rows={2}
        placeholder="How was it? (optional)"
        className="rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
      />
      {state?.error && (
        <p className="text-sm text-red-600" role="alert">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-md bg-green-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "Submitting…" : "Leave a review"}
      </button>
    </form>
  );
}
