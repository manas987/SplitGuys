"use client";
// Loads the next page when scrolled into view; the button is the keyboard / no-IO fallback.
import { useEffect, useRef } from "react";

type Props = { hasNext: boolean; loading: boolean; onLoad: () => void };

export function InfiniteSentinel({ hasNext, loading, onLoad }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !hasNext || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && !loading && onLoad(), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNext, loading, onLoad]);
  if (!hasNext) return null;
  return (
    <div ref={ref} className="flex justify-center py-6">
      <button onClick={onLoad} disabled={loading} className="h-9 rounded-full border border-border bg-surface px-4 text-[13px] font-semibold text-muted hover:bg-bg-subtle">
        {loading ? "Loading…" : "Load more"}
      </button>
    </div>
  );
}
