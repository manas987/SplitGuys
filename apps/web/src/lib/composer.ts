// Composer helpers: which split modes use include toggles, and the date chip label.
import type { SplitType } from "@repo/core";

/** Exact/percent/shares list every member (blank leaves them out); equal/adjustment keep the include toggles. */
export const usesToggles = (mode: SplitType) => mode === "equal" || mode === "adjustment";

export { suggestCategory } from "@repo/core";

const local = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y!, m! - 1, day!);
};

/** "Today", "Yesterday", "30 Nov", or "1 Jan 2025" for another year. Dates are local YYYY-MM-DD. */
export function dateChipLabel(date: string, today: string): string {
  const d = local(date);
  const t = local(today);
  const days = Math.round((t.getTime() - d.getTime()) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };
  if (d.getFullYear() !== t.getFullYear()) opts.year = "numeric";
  return new Intl.DateTimeFormat("en-GB", opts).format(d);
}
