// The web app's single API instance: same-origin, httpOnly session cookie.
import { createApi } from "@repo/api-client";

function toLogin() {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  if (pathname === "/login" || pathname === "/signup") return;
  window.location.assign(`/login?next=${encodeURIComponent(pathname + search)}`);
}

export const api = createApi({ baseUrl: "", credentials: "include", onUnauthorized: toLogin });
