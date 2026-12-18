"use client";
// URL-addressable overlays (?add=1, ?expense=<id>, ?settle=1): read and patch the query string.
// Opening pushes one history entry; closing goes back over it, so browser Back never reopens a closed overlay.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

const OPEN = ["add", "edit", "expense", "settle"];
type Has = Pick<URLSearchParams, "has">;
const isOpen = (p: Has) => OPEN.some((k) => p.has(k));
let pushed = false; // this tab opened the current overlay with a push (a deep-linked one has no entry of ours)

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
      if (how === "back") router.back();
      else router[how](url, { scroll: false });
      if (!isOpen(next)) pushed = false;
      else if (how === "push") pushed = true;
    },
    [params, router, pathname],
  );
  return { params, set };
}

export const OVERLAY_KEYS = ["add", "edit", "expense", "settle", "groupId", "friendId", "from", "to", "currency", "amount"] as const;
export const closeOverlay = Object.fromEntries(OVERLAY_KEYS.map((k) => [k, null]));
