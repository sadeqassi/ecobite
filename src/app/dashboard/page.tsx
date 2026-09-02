import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

// Single post-login landing point that fans out by role, so login/signup
// server actions can redirectTo("/dashboard") without needing to know the
// user's role ahead of the session being established.
export default async function DashboardRedirect() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  if (session.user.role === "VENDOR") redirect("/vendor");
  redirect("/browse");
}
