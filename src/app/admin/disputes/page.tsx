import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { formatCents, formatWindow } from "@/lib/format";
import { resolveDisputeAction } from "@/lib/actions/disputes";

const REASON_LABELS: Record<string, string> = {
  NO_SHOW: "Vendor no-show",
  WRONG_ITEMS: "Wrong items",
  VENDOR_CLOSED: "Vendor closed at pickup",
  OTHER: "Other",
};

export default async function AdminDisputesPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/browse");

  const allDisputes = await db.query.disputes.findMany({
    with: {
      consumer: true,
      order: { with: { listing: { with: { vendor: true } } } },
    },
    orderBy: (d, { asc, desc }) => [asc(d.status), desc(d.createdAt)],
  });

  const open = allDisputes.filter((d) => d.status === "OPEN");
  const decided = allDisputes.filter((d) => d.status !== "OPEN");

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">Disputes</h1>
      <p className="mt-1 text-sm text-neutral-500">{open.length} open</p>

      {open.length === 0 ? (
        <p className="mt-8 text-sm text-neutral-500">Nothing open.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {open.map((d) => (
            <li key={d.id} className="rounded-md border border-neutral-200 p-4">
              <div className="flex items-center justify-between">
                <p className="font-medium text-neutral-900">
                  {REASON_LABELS[d.reason] ?? d.reason}
                </p>
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                  OPEN
                </span>
              </div>
              <p className="mt-1 text-sm text-neutral-600">
                {d.order.listing.title} · {d.order.listing.vendor.businessName} ·{" "}
                {formatCents(d.order.amountCents)} ·{" "}
                {formatWindow(d.order.listing.pickupStart, d.order.listing.pickupEnd)}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                Filed by {d.consumer.email}
              </p>
              <p className="mt-2 text-sm text-neutral-700">{d.description}</p>

              <div className="mt-4 flex flex-col gap-2 border-t border-neutral-100 pt-4 sm:flex-row">
                <form
                  action={resolveDisputeAction.bind(null, d.id, "RESOLVED")}
                  className="flex flex-1 gap-2"
                >
                  <input
                    name="note"
                    required
                    placeholder="Resolution note (shown to the consumer)"
                    className="flex-1 rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-green-700 px-3 py-1.5 text-sm font-medium text-white"
                  >
                    Resolve
                  </button>
                </form>
                <form
                  action={resolveDisputeAction.bind(null, d.id, "DISMISSED")}
                  className="flex flex-1 gap-2"
                >
                  <input
                    name="note"
                    required
                    placeholder="Dismissal note (shown to the consumer)"
                    className="flex-1 rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700"
                  >
                    Dismiss
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      {decided.length > 0 && (
        <>
          <h2 className="mt-12 text-lg font-medium text-neutral-900">Decided</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {decided.map((d) => (
              <li key={d.id} className="rounded-md border border-neutral-200 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-neutral-900">
                    {REASON_LABELS[d.reason] ?? d.reason}
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      d.status === "RESOLVED"
                        ? "bg-green-100 text-green-800"
                        : "bg-neutral-100 text-neutral-600"
                    }`}
                  >
                    {d.status}
                  </span>
                </div>
                {d.resolutionNote && (
                  <p className="mt-1 text-sm text-neutral-600">{d.resolutionNote}</p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
