// Mobile-only copy helpers. Display dates live in @repo/core (dates.ts).
import { waitText } from "@repo/core";

/** Rate-limit lockout copy from the Retry-After seconds. */
export function retryText(sec: number | undefined): string {
  return sec ? `Try again ${waitText(sec)}` : "Try again in a few minutes";
}
