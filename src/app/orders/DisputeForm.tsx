"use client";

import { useActionState, useState } from "react";
import { fileDisputeAction } from "@/lib/actions/disputes";

const REASONS: { value: string; label: string }[] = [
  { value: "NO_SHOW", label: "Vendor was a no-show" },
  { value: "WRONG_ITEMS", label: "Wrong items" },
  { value: "VENDOR_CLOSED", label: "Vendor was closed at pickup" },
  { value: "OTHER", label: "Other" },
];

export default function DisputeForm({ orderId }: { orderId: string }) {
  const [state, formAction, pending] = useActionState(fileDisputeAction, null);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-3 text-sm text-red-600 underline"
      >
        Report an issue
      </button>
    );
  }

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-2 rounded-md bg-red-50 p-3">
      <input type="hidden" name="orderId" value={orderId} />
      <select
        name="reason"
        required
        defaultValue=""
        className="rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
      >
        <option value="" disabled>
          Reason
        </option>
        {REASONS.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>
      <textarea
        name="description"
        required
        rows={2}
        placeholder="What happened?"
        className="rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
      />
      {state?.error && (
        <p className="text-sm text-red-600" role="alert">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60"
        >
          {pending ? "Submitting…" : "Submit"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-sm text-neutral-500"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
