import { auth } from "@/lib/auth";

/** Shared by every admin-only page/action. */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    throw new Error("Admin access required");
  }
  return session.user;
}
