// Display-only currency conversion. Rates are "units per 1 base" (any base; only ratios matter).
// ponytail: floats here are fine, converted totals are shown as "≈", never stored or settled.
import { getCurrency } from "./currencies";
import type { Minor } from "./types";

export type Rates = Record<string, number>;

const tryDecimals = (code: string) => { try { return getCurrency(code).decimals; } catch { return null; } };

export function convertMinor(minor: Minor, from: string, to: string, rates: Rates): Minor | null {
  if (from === to) return minor;
  const rf = rates[from], rt = rates[to], df = tryDecimals(from), dt = tryDecimals(to);
  if (!rf || !rt || df === null || dt === null) return null;
  return BigInt(Math.round((Number(minor) / 10 ** df / rf) * rt * 10 ** dt));
}

/** Σ amounts in `to`. `missing` = currencies with no rate (left out); `mixed` = more than one currency went in. */
export function sumIn(items: { minor: string | Minor; currency: string }[], to: string, rates: Rates) {
  let minor = 0n;
  const missing = new Set<string>();
  for (const i of items) {
    const v = convertMinor(BigInt(i.minor), i.currency, to, rates);
    if (v === null) missing.add(i.currency); else minor += v;
  }
  return { minor, missing: [...missing], mixed: new Set(items.map((i) => i.currency)).size > 1 };
}

type Total = { currencyCode: string; owedToMeMinor: string; iOweMinor: string; netMinor: string };

/** Balance totals in several currencies → one ≈ row in `to`. Null when there's only one currency or a rate is missing
 *  (callers then show the exact per-currency rows instead). */
export function combineTotals(totals: Total[], to: string, rates: Rates): Total | null {
  if (new Set(totals.map((t) => t.currencyCode)).size < 2) return null;
  const owed = sumIn(totals.map((t) => ({ minor: t.owedToMeMinor, currency: t.currencyCode })), to, rates);
  const owe = sumIn(totals.map((t) => ({ minor: t.iOweMinor, currency: t.currencyCode })), to, rates);
  if (owed.missing.length || owe.missing.length) return null;
  return { currencyCode: to, owedToMeMinor: String(owed.minor), iOweMinor: String(owe.minor), netMinor: String(owed.minor - owe.minor) };
}
