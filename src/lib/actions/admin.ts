"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { vendorProfiles } from "@/db/schema";
import { requireAdmin } from "@/lib/admin";

export async function approveVendorAction(vendorProfileId: string) {
  await requireAdmin();

  await db
    .update(vendorProfiles)
    .set({
      verified: true,
      verificationStatus: "APPROVED",
      verificationNote: null,
      verificationReviewedAt: new Date(),
    })
    .where(eq(vendorProfiles.id, vendorProfileId));

  revalidatePath("/admin/verifications");
}

export async function rejectVendorAction(
  vendorProfileId: string,
  formData: FormData,
) {
  await requireAdmin();

  const note = String(formData.get("note") ?? "").trim();
  if (!note) {
    // Kept deliberately simple: a reject with no reason isn't actionable
    // for the vendor, so just no-op rather than build out a full error
    // path for what the client already marks `required`.
    return;
  }

  await db
    .update(vendorProfiles)
    .set({
      verified: false,
      verificationStatus: "REJECTED",
      verificationNote: note,
      verificationReviewedAt: new Date(),
    })
    .where(eq(vendorProfiles.id, vendorProfileId));

  revalidatePath("/admin/verifications");
}
