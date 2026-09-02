import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

const VENDOR_PREFIX = "/vendor";
const CONSUMER_ONLY = ["/browse"]; // vendors manage from /vendor instead

// Route-level gate only — every Server Action behind these routes also
// re-checks session/role itself (see src/lib/actions/*), since a Server
// Action can be POSTed to directly and won't necessarily pass through
// Proxy's matcher.
export async function proxy(request: NextRequest) {
  const session = await auth();
  const { pathname } = request.nextUrl;

  const isVendorRoute = pathname.startsWith(VENDOR_PREFIX);
  const isConsumerRoute = CONSUMER_ONLY.some((p) => pathname.startsWith(p));

  if ((isVendorRoute || isConsumerRoute) && !session?.user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isVendorRoute && session?.user && session.user.role !== "VENDOR") {
    return NextResponse.redirect(new URL("/browse", request.url));
  }

  if (isConsumerRoute && session?.user && session.user.role === "VENDOR") {
    return NextResponse.redirect(new URL("/vendor", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/vendor/:path*", "/browse/:path*"],
};
