import { z } from "zod";

// Shared account field rules — used by signup and by scripts/create-admin.ts
// so an admin account can never be created with weaker rules than a user.
export const nameField = z.string().trim().min(1, "Name is required").max(120);
export const emailField = z.email("Enter a valid email");
export const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters");

export const signupSchema = z
  .object({
    name: nameField,
    email: emailField,
    password: passwordField,
    role: z.enum(["CONSUMER", "VENDOR"]),
    // Vendor-only fields — validated conditionally below.
    businessName: z.string().trim().max(160).optional(),
    address: z.string().trim().max(300).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role !== "VENDOR") return;
    if (!data.businessName) {
      ctx.addIssue({
        code: "custom",
        path: ["businessName"],
        message: "Business name is required for vendor accounts",
      });
    }
    if (!data.address) {
      ctx.addIssue({
        code: "custom",
        path: ["address"],
        message: "Business address is required for vendor accounts",
      });
    }
    if (data.lat === undefined || data.lng === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["lat"],
        message:
          "Location is required — use \"Use my current location\" or enter coordinates",
      });
    }
  });

export const loginSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

export const listingSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160),
  description: z.string().trim().max(2000).optional().default(""),
  originalPrice: z.coerce.number().positive("Must be greater than 0"),
  discountedPrice: z.coerce.number().positive("Must be greater than 0"),
  quantityTotal: z.coerce
    .number()
    .int()
    .positive("Must be at least 1"),
  pickupStart: z.string().min(1, "Pickup start is required"),
  pickupEnd: z.string().min(1, "Pickup end is required"),
});
