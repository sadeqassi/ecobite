"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { listings, vendorProfiles } from "@/db/schema";
import { auth } from "@/lib/auth";
import { listingSchema } from "@/lib/validation";

async function requireVendorProfile() {
  const session = await auth();
  if (!session?.user || session.user.role !== "VENDOR") {
    throw new Error("Only vendor accounts can manage listings");
  }
  const profile = await db.query.vendorProfiles.findFirst({
    where: eq(vendorProfiles.userId, session.user.id),
  });
  if (!profile) {
    throw new Error("Vendor profile not found for this account");
  }
  return profile;
}

export async function createListingAction(
  _prevState: { error: string } | null,
  formData: FormData,
): Promise<{ error: string } | null> {
  const profile = await requireVendorProfile();

  const parsed = listingSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    originalPrice: formData.get("originalPrice"),
    discountedPrice: formData.get("discountedPrice"),
    quantityTotal: formData.get("quantityTotal"),
    pickupStart: formData.get("pickupStart"),
    pickupEnd: formData.get("pickupEnd"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const pickupStart = new Date(data.pickupStart);
  const pickupEnd = new Date(data.pickupEnd);
  if (pickupEnd <= pickupStart) {
    return { error: "Pickup window end must be after the start" };
  }
  if (data.discountedPrice >= data.originalPrice) {
    return { error: "Discounted price must be less than the original price" };
  }

  await db.insert(listings).values({
    vendorId: profile.id,
    title: data.title,
    description: data.description,
    originalPriceCents: Math.round(data.originalPrice * 100),
    discountedPriceCents: Math.round(data.discountedPrice * 100),
    quantityTotal: data.quantityTotal,
    quantityAvailable: data.quantityTotal,
    pickupStart,
    pickupEnd,
    lat: profile.lat,
    lng: profile.lng,
  });

  revalidatePath("/vendor");
  redirect("/vendor");
}

export async function cancelListingAction(listingId: string) {
  const profile = await requireVendorProfile();

  const listing = await db.query.listings.findFirst({
    where: eq(listings.id, listingId),
  });
  if (!listing || listing.vendorId !== profile.id) {
    throw new Error("Listing not found");
  }

  await db
    .update(listings)
    .set({ status: "CANCELLED" })
    .where(eq(listings.id, listingId));

  revalidatePath("/vendor");
}
