// Web-only display helpers. Shared wording, dates and initials live in @repo/core (display, dates, activity).
import { MONTHS, tintIndex } from "@repo/core";

export const REPO_URL = "https://github.com/manas987/SplitGuys";

const abs = (v: bigint) => (v < 0n ? -v : v);
export function sortBalances<T>(rows: T[], amount: (r: T) => string | bigint): T[] {
  return [...rows].sort((a, b) => {
    const d = abs(BigInt(amount(b))) - abs(BigInt(amount(a)));
    return d > 0n ? 1 : d < 0n ? -1 : 0;
  });
}

const TINTS = ["#E8EEDB", "#F6E3D3", "#E1E7F5", "#F1E1EC", "#EFE8D2", "#DDEFEA"];
export const avatarTint = (id: string): string => TINTS[tintIndex(id, TINTS.length)]!;

/** "2026-12-01" → { month: "DEC", day: "1" } for expense date blocks. */
export function dateBlock(date: string) {
  const [, m, d] = date.split("-").map(Number);
  return { month: MONTHS[m! - 1]!.toUpperCase(), day: String(d) };
}

/** Post-login redirect target: same-origin paths only. Resolved like the browser would (which strips tab/newline, so "/\t/evil.com" → //evil.com). */
export function safeNext(next: string | null | undefined): string {
  const base = "http://same.invalid";
  if (!next || !next.startsWith("/")) return "/dashboard";
  try {
    const u = new URL(next, base);
    if (u.origin !== base || !u.pathname.startsWith("/") || u.pathname.startsWith("//")) return "/dashboard";
    return u.pathname + u.search + u.hash;
  } catch {
    return "/dashboard";
  }
}
