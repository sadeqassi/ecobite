import Link from "next/link";
import { auth, signOut } from "@/lib/auth";

export default async function Nav() {
  const session = await auth();

  return (
    <header className="border-b border-neutral-200">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
        <Link href="/" className="text-lg font-semibold text-green-700">
          EcoBite
        </Link>

        <nav className="flex items-center gap-4 text-sm">
          {!session?.user && (
            <>
              <Link href="/browse" className="text-neutral-600">
                Browse
              </Link>
              <Link href="/login" className="text-neutral-600">
                Log in
              </Link>
              <Link
                href="/signup"
                className="rounded-md bg-green-700 px-3 py-1.5 font-medium text-white"
              >
                Sign up
              </Link>
            </>
          )}

          {session?.user?.role === "VENDOR" && (
            <>
              <Link href="/vendor" className="text-neutral-600">
                Dashboard
              </Link>
              <SignOutButton />
            </>
          )}

          {session?.user?.role === "CONSUMER" && (
            <>
              <Link href="/browse" className="text-neutral-600">
                Browse
              </Link>
              <Link href="/orders" className="text-neutral-600">
                Orders
              </Link>
              <SignOutButton />
            </>
          )}

          {session?.user?.role === "ADMIN" && (
            <>
              <Link href="/admin" className="text-neutral-600">
                Admin
              </Link>
              <SignOutButton />
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

function SignOutButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/" });
      }}
    >
      <button className="text-neutral-600 underline">Log out</button>
    </form>
  );
}
