// Loading / error placeholders shared by every view.
import { isApiError } from "@repo/api-client";
import { cn } from "../lib/cn";

/** A shimmering bar (respects reduced motion via the global rule). Meant to sit on a surface card. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("shimmer rounded-md", className)} />;
}

/** Placeholder card shaped like the real ones: avatar circle + two lines on a bordered surface (audit #63). */
export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div data-testid="loading" className={cn("flex flex-col justify-between gap-4 rounded-lg border border-border bg-surface p-5", className)}>
      <div className="flex items-center gap-3">
        <Skeleton className="size-14 rounded-[14px]" />
        <div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-1/3" /></div>
      </div>
      <Skeleton className="h-6 w-2/3 rounded-full" />
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div data-testid="loading" className="overflow-hidden rounded-lg border border-border bg-surface">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-border px-4 py-[14px] last:border-0">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const notFound = isApiError(error, "NOT_FOUND");
  return (
    <div data-testid="error-state" role="alert" className="rounded-lg border border-border bg-surface px-6 py-10 text-center">
      <h2 className="font-serif text-[28px] leading-[34px]">{notFound ? "Not found." : "Something went wrong."}</h2>
      <p className="mt-2 text-muted">
        {notFound ? "This page doesn't exist, or you don't have access to it." : "We couldn't load this. Check your connection and try again."}
      </p>
      {onRetry && !notFound && (
        <button onClick={onRetry} className="mt-5 h-10 rounded-full border border-border-strong bg-surface px-5 font-semibold hover:bg-bg-subtle">
          Try again
        </button>
      )}
    </div>
  );
}
