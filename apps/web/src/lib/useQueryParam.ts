"use client";
// URL-addressable overlays (?add=1, ?expense=<id>, ?settle=1): read and patch the query string.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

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
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, router, pathname],
  );
  return { params, set };
}

export const OVERLAY_KEYS = ["add", "edit", "expense", "settle", "groupId", "friendId", "from", "to", "currency", "amount"] as const;
export const closeOverlay = Object.fromEntries(OVERLAY_KEYS.map((k) => [k, null]));
