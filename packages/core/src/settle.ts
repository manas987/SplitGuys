// Settle-up and amount-typing helpers shared by web and mobile.
import { formatMoney, parseMoney } from "./money";
import type { Minor } from "./types";

export type SettleResult = { ok: true; minor: Minor; rest: Minor } | { ok: false; error: string };

/** Partial payments are fine; paying more than is owed (an advance) is not. */
export function settleAmount(input: string, owed: Minor, code: string): SettleResult {
  let minor = 0n;
  try {
    minor = parseMoney(input.trim(), code);
  } catch {
    /* invalid → 0 → error below */
  }
  if (minor <= 0n) return { ok: false, error: "Enter a valid amount" };
  if (minor > owed) return { ok: false, error: `That's more than the ${formatMoney(owed, code)} owed` };
  return { ok: true, minor, rest: owed - minor };
}

/** Accepts a keystroke only if the amount is still digits + maths ("10+20", "3 x 4"), one dot per number; "," is typed as ".". */
export function sanitizeAmountInput(next: string, prev: string): string {
  const v = next.replace(/,/g, ".");
  return /^[\d.+\-*/()x×÷ ]*$/i.test(v) && v.split(/[^\d.]/).every((n) => /^\d*\.?\d*$/.test(n)) ? v : prev;
}
