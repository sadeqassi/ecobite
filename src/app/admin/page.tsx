import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

// The only admin surface today is the verification queue — this route
// exists so "/admin" itself is a sensible thing to type/link, and just
// forwards there. Add more sections here as the admin surface grows.
export default async function AdminHome() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/browse");
  redirect("/admin/verifications");
}
