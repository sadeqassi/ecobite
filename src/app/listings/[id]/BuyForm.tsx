"use client";

import { useActionState, useState } from "react";
import { startCheckoutAction } from "@/lib/actions/checkout";

export default function BuyForm({
  listingId,
  quantityAvailable,
}: {
  listingId: string;
  quantityAvailable: number;
}) {
  const [state, formAction, pending] = useActionState(
    startCheckoutAction,
    null,
  );
  const [quantity, setQuantity] = useState(1);

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-3">
      <input type="hidden" name="listingId" value={listingId} />
      <label className="flex items-center gap-2 text-sm">
        <span className="font-medium text-neutral-700">Quantity</span>
        <input
          type="number"
          name="quantity"
          min={1}
          max={quantityAvailable}
          value={quantity}
          onChange={(e) => setQuantity(Number(e.target.value))}
          className="w-20 rounded-md border border-neutral-300 px-2 py-1"
        />
      </label>

      {state?.error && (
        <p className="text-sm text-red-600" role="alert">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-green-700 px-4 py-2 font-medium text-white disabled:opacity-60"
      >
        {pending ? "Starting checkout…" : "Buy now"}
      </button>
    </form>
  );
}
