// Next 16 proxy: cookie *presence* only; the API validates the session (spec §6).
import { NextResponse, type NextRequest } from "next/server";

const APP = ["/dashboard", "/activity", "/expenses", "/groups", "/friends", "/account", "/import", "/spending", "/join"];
const AUTH = ["/login"];
const under = (path: string, roots: string[]) => roots.some((r) => path === r || path.startsWith(`${r}/`));

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const signedIn = req.cookies.has("sw_session");
  if (!signedIn && under(pathname, APP)) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (signedIn && under(pathname, AUTH)) return NextResponse.redirect(new URL("/dashboard", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/activity/:path*", "/expenses/:path*", "/groups/:path*", "/friends/:path*", "/account/:path*", "/import/:path*", "/spending/:path*", "/join/:path*", "/login"],
};
