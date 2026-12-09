import Link from "next/link";
import { cn } from "../lib/cn";

/** Wordmark: a split circle + "Split" in the display face and "Guys" in the accent italic, like the hero headline. */
export function Logo({ compact, className, href = "/" }: { compact?: boolean; className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 text-text", className)} aria-label="SplitGuys home">
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden>
        <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M16 2a14 14 0 0 1 0 28z" fill="currentColor" />
        <circle cx="16" cy="16" r="4" fill="var(--bg)" />
      </svg>
      {!compact && (
        <span className="text-[22px] leading-none tracking-[-0.02em]">
          <span className="font-display">Split</span><span className="font-accent italic">Guys</span>
        </span>
      )}
    </Link>
  );
}
