"use client";
// URL-addressable overlays (?add=1, ?expense=<id>, ?settle=1): read and patch the query string.
// Opening pushes one history entry; closing goes back over it, so browser Back never reopens a closed overlay.
// Query-only, so no server request: they open and close offline too.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

const OPEN = ["add", "edit", "expense", "settle"];
type Has = Pick<URLSearchParams, "has">;
const isOpen = (p: Has) => OPEN.some((k) => p.has(k));
let pushed = false; // this tab opened the current overlay with a push (a deep-linked one has no entry of ours)
// Browser Back/Forward lands on an entry we can't vouch for (maybe a deep link), so stop trusting `pushed` there.
if (typeof window !== "undefined") window.addEventListener("popstate", () => { pushed = false; });

export function overlayNav(prev: Has, next: Has, ours: boolean): "push" | "replace" | "back" {
  if (!isOpen(prev)) return "push";
  return isOpen(next) || !ours ? "replace" : "back";
}

export function useQueryParams() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const set = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined) next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      const url = qs ? `${pathname}?${qs}` : pathname;
      const how = overlayNav(params, next, pushed);
      // Native history (Next syncs useSearchParams): query-only changes need no server round trip, so overlays work offline.
      if (how === "back") router.back();
      else window.history[how === "push" ? "pushState" : "replaceState"](null, "", url);
      if (!isOpen(next)) pushed = false;
      else if (how === "push") pushed = true;
    },
    [params, router, pathname],
  );
  return { params, set };
}

export const OVERLAY_KEYS = ["add", "edit", "expense", "settle", "groupId", "friendId", "from", "to", "currency", "amount"] as const;
export const closeOverlay = Object.fromEntries(OVERLAY_KEYS.map((k) => [k, null]));

/** The URL (path + query + hash) without `key`. */
export function withoutParam(href: string, key: string): string {
  const u = new URL(href);
  u.searchParams.delete(key);
  return u.pathname + u.search + u.hash;
}

/** `?key=1` opens something once: true on first render, then the param is dropped (no new history entry), so a refresh doesn't reopen it. */
export function useOnceParam(key: string): [boolean, (open: boolean) => void] {
  const asked = useSearchParams().get(key) === "1";
  const [open, setOpen] = useState(asked);
  // Asked again while already on the page (sidebar "New group" on /groups): open again (hunt #97).
  const [seen, setSeen] = useState(asked);
  if (asked !== seen) {
    setSeen(asked);
    if (asked) setOpen(true);
  }
  useEffect(() => {
    if (asked) window.history.replaceState(null, "", withoutParam(window.location.href, key));
  }, [asked, key]);
  return [open, setOpen];
}
