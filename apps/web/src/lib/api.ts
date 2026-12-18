// The web app's single API instance: same-origin, httpOnly session cookie.
import { createApi } from "@repo/api-client";

let redirecting = false; // parallel 401s must not each navigate; the page unloads on replace anyway

/** replace(), not assign(): a bounce to /login must not stack history entries. */
export function toLogin() {
  if (typeof window === "undefined" || redirecting) return;
  const { pathname, search } = window.location;
  if (pathname === "/login") return;
  redirecting = true;
  window.location.replace(`/login?next=${encodeURIComponent(pathname + search)}`);
}

/** Hard redirect that a racing 401 bounce can't override (e.g. after deleting the account, every refetch is a 401). */
export function leaveTo(url: string) {
  redirecting = true;
  window.location.replace(url);
}

export const api = createApi({ baseUrl: "", credentials: "include", onUnauthorized: toLogin });
