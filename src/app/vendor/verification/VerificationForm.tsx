"use client";

import { useActionState } from "react";
import { submitVerificationAction } from "@/lib/actions/verification";

export default function VerificationForm({
  ctaLabel,
}: {
  ctaLabel: string;
}) {
  const [state, formAction, pending] = useActionState(
    submitVerificationAction,
    null,
  );

  return (
    <form action={formAction} className="mt-6 flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-neutral-700">
          Business license
        </span>
        <input
          name="businessLicense"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          required
          className="rounded-md border border-neutral-300 px-3 py-2 text-sm"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-neutral-700">
          Food handler certificate
        </span>
        <input
          name="foodHandlerCert"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          required
          className="rounded-md border border-neutral-300 px-3 py-2 text-sm"
        />
      </label>
      <p className="text-xs text-neutral-500">PDF, PNG, or JPEG — up to 5MB each.</p>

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
        {pending ? "Submitting…" : ctaLabel}
      </button>
    </form>
  );
}
