// The web app's single API instance: same-origin, httpOnly session cookie.
import { createApi } from "@repo/api-client";

let redirecting = false; // parallel 401s must not each navigate; the page unloads on replace anyway

/** replace(), not assign(): a bounce to /login must not stack history entries. */
export function toLogin() {
  if (typeof window === "undefined" || redirecting) return;
  const { pathname, search } = window.location;
  if (pathname === "/login" || pathname === "/signup") return;
  redirecting = true;
  window.location.replace(`/login?next=${encodeURIComponent(pathname + search)}`);
}

export const api = createApi({ baseUrl: "", credentials: "include", onUnauthorized: toLogin });
