"use client";
// Loads the next page when scrolled into view; the button is the keyboard / no-IO fallback.
// After a failed page it stops auto-loading (no request loop) and the button retries.
import { useEffect, useRef } from "react";

type Props = { hasNext: boolean; loading: boolean; failed?: boolean; onLoad: () => void };

export function InfiniteSentinel({ hasNext, loading, failed, onLoad }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const load = useRef(onLoad);
  useEffect(() => { load.current = onLoad; });
  useEffect(() => {
    const el = ref.current;
    if (!el || !hasNext || failed || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && !loading && load.current(), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNext, loading, failed]);
  if (!hasNext) return null;
  return (
    <div ref={ref} className="flex justify-center py-6">
      <button type="button" onClick={onLoad} disabled={loading} className="h-9 rounded-full border border-border bg-surface px-4 text-[13px] font-semibold text-muted hover:bg-bg-subtle">
        {loading ? "Loading…" : failed ? "Couldn't load more · Retry" : "Load more"}
      </button>
    </div>
  );
}
