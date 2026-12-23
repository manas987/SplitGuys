// Next 16 proxy: cookie *presence* only; the API validates the session (spec §6).
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "./lib/format";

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
  // Already signed in: go where the link meant to (e.g. "Sign in to delete" → /account), not always the dashboard (hunt #54).
  if (signedIn && under(pathname, AUTH)) return NextResponse.redirect(new URL(safeNext(req.nextUrl.searchParams.get("next")), req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/activity/:path*", "/expenses/:path*", "/groups/:path*", "/friends/:path*", "/account/:path*", "/import/:path*", "/spending/:path*", "/join/:path*", "/login"],
};
