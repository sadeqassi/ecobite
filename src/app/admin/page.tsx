import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/db";

export default async function AdminHome() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/browse");

  const [pendingVerifications, openDisputes] = await Promise.all([
    db.query.vendorProfiles.findMany({
      where: (vp, { eq }) => eq(vp.verificationStatus, "PENDING"),
      columns: { id: true },
    }),
    db.query.disputes.findMany({
      where: (d, { eq }) => eq(d.status, "OPEN"),
      columns: { id: true },
    }),
  ]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-neutral-900">Admin</h1>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href="/admin/verifications"
          className="rounded-md border border-neutral-200 p-4 hover:border-neutral-300"
        >
          <p className="font-medium text-neutral-900">Vendor verifications</p>
          <p className="mt-1 text-sm text-neutral-500">
            {pendingVerifications.length} pending review
          </p>
        </Link>
        <Link
          href="/admin/disputes"
          className="rounded-md border border-neutral-200 p-4 hover:border-neutral-300"
        >
          <p className="font-medium text-neutral-900">Disputes</p>
          <p className="mt-1 text-sm text-neutral-500">
            {openDisputes.length} open
          </p>
        </Link>
      </div>
    </div>
  );
}
