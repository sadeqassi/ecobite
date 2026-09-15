import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { signedDocumentPath } from "@/lib/document-signing";
import { approveVendorAction, rejectVendorAction } from "@/lib/actions/admin";

const DOCUMENT_LABELS: Record<string, string> = {
  BUSINESS_LICENSE: "Business license",
  FOOD_HANDLER_CERT: "Food handler certificate",
};

export default async function AdminVerificationsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/browse");

  const profiles = await db.query.vendorProfiles.findMany({
    where: (vp, { ne }) => ne(vp.verificationStatus, "UNSUBMITTED"),
    with: { documents: true },
    // Grouped into pending/decided in JS below — this just orders each
    // group's most-recently-reviewed vendor first.
    orderBy: (vp, { desc }) => [desc(vp.verificationReviewedAt)],
  });

  const pending = profiles.filter((p) => p.verificationStatus === "PENDING");
  const decided = profiles.filter((p) => p.verificationStatus !== "PENDING");

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">
        Vendor verification queue
      </h1>
      <p className="mt-1 text-sm text-neutral-500">
        {pending.length} pending review
      </p>

      {pending.length === 0 ? (
        <p className="mt-8 text-sm text-neutral-500">Nothing pending — nice.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-4">
          {pending.map((profile) => (
            <VendorCard key={profile.id} profile={profile} />
          ))}
        </ul>
      )}

      {decided.length > 0 && (
        <>
          <h2 className="mt-12 text-lg font-medium text-neutral-900">
            Previously reviewed
          </h2>
          <ul className="mt-4 flex flex-col gap-4">
            {decided.map((profile) => (
              <VendorCard key={profile.id} profile={profile} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function VendorCard({
  profile,
}: {
  profile: {
    id: string;
    businessName: string;
    address: string;
    verificationStatus: string;
    verificationNote: string | null;
    documents: {
      id: string;
      kind: string;
      fileName: string;
    }[];
  };
}) {
  const isPending = profile.verificationStatus === "PENDING";

  return (
    <li className="rounded-md border border-neutral-200 p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium text-neutral-900">{profile.businessName}</p>
          <p className="text-sm text-neutral-500">{profile.address}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            profile.verificationStatus === "APPROVED"
              ? "bg-green-100 text-green-800"
              : profile.verificationStatus === "REJECTED"
                ? "bg-red-100 text-red-800"
                : "bg-amber-100 text-amber-800"
          }`}
        >
          {profile.verificationStatus}
        </span>
      </div>

      <ul className="mt-3 flex flex-col gap-1">
        {profile.documents.map((doc) => (
          <li key={doc.id}>
            <a
              href={signedDocumentPath(doc.id)}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-green-700 underline"
            >
              {DOCUMENT_LABELS[doc.kind] ?? doc.kind}: {doc.fileName}
            </a>
          </li>
        ))}
      </ul>

      {profile.verificationNote && (
        <p className="mt-2 text-sm text-neutral-600">
          <span className="font-medium">Note:</span> {profile.verificationNote}
        </p>
      )}

      {isPending && (
        <div className="mt-4 flex flex-col gap-3 border-t border-neutral-100 pt-4 sm:flex-row sm:items-start">
          <form
            action={async () => {
              "use server";
              await approveVendorAction(profile.id);
            }}
          >
            <button
              type="submit"
              className="rounded-md bg-green-700 px-3 py-1.5 text-sm font-medium text-white"
            >
              Approve
            </button>
          </form>

          <form
            action={rejectVendorAction.bind(null, profile.id)}
            className="flex flex-1 gap-2"
          >
            <input
              name="note"
              required
              placeholder="Reason for rejecting (shown to the vendor)"
              className="flex-1 rounded-md border border-neutral-300 px-2 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700"
            >
              Reject
            </button>
          </form>
        </div>
      )}
    </li>
  );
}
