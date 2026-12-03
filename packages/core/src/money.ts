import { getCurrency } from "./currencies";
import { MAX_AMOUNT_MINOR, SplitError } from "./errors";
import type { Minor } from "./types";

/** Strict integer string → bigint. */
export function toMinor(s: string): Minor {
  if (!/^-?\d+$/.test(s)) throw new Error(`Invalid minor amount: ${JSON.stringify(s)}`);
  return BigInt(s);
}

/** User-typed decimal ("12.3") → minor units. Non-negative, at most the currency's decimals. */
export function parseMoney(input: string, code: string): Minor {
  const { decimals } = getCurrency(code);
  const m = /^(\d+)(?:\.(\d+))?$/.exec(input);
  if (!m || (m[2] ?? "").length > decimals) throw new Error(`Invalid amount: ${JSON.stringify(input)}`);
  const minor = BigInt(m[1]! + (m[2] ?? "").padEnd(decimals, "0"));
  if (minor > MAX_AMOUNT_MINOR) throw new SplitError("AMOUNT_OUT_OF_RANGE");
  return minor;
}

function split(minor: Minor, code: string): [neg: boolean, int: string, frac: string] {
  const { decimals } = getCurrency(code);
  const neg = minor < 0n;
  const digits = (neg ? -minor : minor).toString().padStart(decimals + 1, "0");
  const cut = digits.length - decimals;
  return [neg, digits.slice(0, cut), digits.slice(cut)];
}

export function toDecimalString(minor: Minor, code: string): string {
  const [neg, int, frac] = split(minor, code);
  return (neg ? "-" : "") + int + (frac ? "." + frac : "");
}

export function formatMoney(minor: Minor | string, code: string, opts: { signed?: boolean } = {}): string {
  const value = typeof minor === "string" ? toMinor(minor) : minor;
  const [neg, int, frac] = split(value, code);
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = neg ? "-" : opts.signed && value > 0n ? "+" : "";
  return sign + getCurrency(code).symbol + grouped + (frac ? "." + frac : "");
}
