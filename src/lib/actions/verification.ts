"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { vendorDocuments, vendorProfiles } from "@/db/schema";
import { requireVendorProfile } from "@/lib/vendor";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5MB — a photographed license/cert comfortably fits.
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);

async function readAndValidateFile(
  formData: FormData,
  field: string,
  label: string,
): Promise<{ error: string } | { file: File; buffer: Buffer }> {
  const file = formData.get(field);
  if (!(file instanceof File) || file.size === 0) {
    return { error: `${label} is required` };
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return { error: `${label} must be a PDF, PNG, or JPEG` };
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return { error: `${label} must be under 5MB` };
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  return { file, buffer };
}

export async function submitVerificationAction(
  _prevState: { error: string } | null,
  formData: FormData,
): Promise<{ error: string } | null> {
  const profile = await requireVendorProfile();

  const license = await readAndValidateFile(
    formData,
    "businessLicense",
    "Business license",
  );
  if ("error" in license) return license;

  const cert = await readAndValidateFile(
    formData,
    "foodHandlerCert",
    "Food handler certificate",
  );
  if ("error" in cert) return cert;

  await db.transaction(async (tx) => {
    // A resubmission replaces the previous documents of each kind rather
    // than accumulating them — an admin reviewing the queue should only
    // ever see the vendor's current, most-recent paperwork.
    await tx
      .delete(vendorDocuments)
      .where(
        and(
          eq(vendorDocuments.vendorProfileId, profile.id),
          eq(vendorDocuments.kind, "BUSINESS_LICENSE"),
        ),
      );
    await tx
      .delete(vendorDocuments)
      .where(
        and(
          eq(vendorDocuments.vendorProfileId, profile.id),
          eq(vendorDocuments.kind, "FOOD_HANDLER_CERT"),
        ),
      );

    await tx.insert(vendorDocuments).values([
      {
        vendorProfileId: profile.id,
        kind: "BUSINESS_LICENSE",
        fileName: license.file.name,
        mimeType: license.file.type,
        fileSizeBytes: license.file.size,
        data: license.buffer,
      },
      {
        vendorProfileId: profile.id,
        kind: "FOOD_HANDLER_CERT",
        fileName: cert.file.name,
        mimeType: cert.file.type,
        fileSizeBytes: cert.file.size,
        data: cert.buffer,
      },
    ]);

    await tx
      .update(vendorProfiles)
      .set({
        verificationStatus: "PENDING",
        verificationNote: null,
        verificationReviewedAt: null,
      })
      .where(eq(vendorProfiles.id, profile.id));
  });

  revalidatePath("/vendor/verification");
  return null;
}
