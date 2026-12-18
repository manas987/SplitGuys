// Mobile-only copy helpers. Display dates live in @repo/core (dates.ts).

/** Rate-limit lockout copy from the Retry-After seconds. */
export function retryText(sec: number | undefined): string {
  if (!sec) return "Try again in a few minutes";
  return sec < 60 ? `Try again in ${sec} s` : `Try again in ${Math.ceil(sec / 60)} min`;
}
