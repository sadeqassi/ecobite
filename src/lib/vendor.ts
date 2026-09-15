import { eq } from "drizzle-orm";
import { db } from "@/db";
import { vendorProfiles } from "@/db/schema";
import { auth } from "@/lib/auth";

/** Shared by every vendor-only server action (listings, verification). */
export async function requireVendorProfile() {
  const session = await auth();
  if (!session?.user || session.user.role !== "VENDOR") {
    throw new Error("Only vendor accounts can do this");
  }
  const profile = await db.query.vendorProfiles.findFirst({
    where: eq(vendorProfiles.userId, session.user.id),
  });
  if (!profile) {
    throw new Error("Vendor profile not found for this account");
  }
  return profile;
}
