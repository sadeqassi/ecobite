import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import VerificationForm from "./VerificationForm";

const STATUS_COPY: Record<
  string,
  { label: string; className: string; blurb: string }
> = {
  UNSUBMITTED: {
    label: "Not submitted",
    className: "bg-neutral-100 text-neutral-600",
    blurb:
      "Upload your business license and food handler certificate to get verified.",
  },
  PENDING: {
    label: "Pending review",
    className: "bg-amber-100 text-amber-800",
    blurb: "An admin is reviewing your documents — this usually doesn't take long.",
  },
  APPROVED: {
    label: "Verified",
    className: "bg-green-100 text-green-800",
    blurb: "You're verified. You can resubmit below if a document needs updating (e.g. a renewed license).",
  },
  REJECTED: {
    label: "Needs changes",
    className: "bg-red-100 text-red-800",
    blurb: "Your submission needs changes — see the note below, then resubmit.",
  },
};

export default async function VendorVerificationPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "VENDOR") redirect("/browse");

  const profile = await db.query.vendorProfiles.findFirst({
    where: (vp, { eq }) => eq(vp.userId, session.user.id),
  });
  if (!profile) redirect("/login");

  const status = STATUS_COPY[profile.verificationStatus] ?? STATUS_COPY.UNSUBMITTED;

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">
        Vendor verification
      </h1>
      <p className="mt-1 text-sm text-neutral-500">{profile.businessName}</p>

      <div className="mt-6 flex items-center gap-3">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}
        >
          {status.label}
        </span>
      </div>
      <p className="mt-2 text-sm text-neutral-600">{status.blurb}</p>

      {profile.verificationStatus === "REJECTED" && profile.verificationNote && (
        <div className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-medium">Admin note</p>
          <p className="mt-1">{profile.verificationNote}</p>
        </div>
      )}

      {profile.verificationStatus !== "PENDING" && (
        <VerificationForm
          ctaLabel={
            profile.verificationStatus === "UNSUBMITTED"
              ? "Submit for review"
              : "Resubmit"
          }
        />
      )}
    </div>
  );
}
