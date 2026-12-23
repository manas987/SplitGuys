import { getCurrency } from "./currencies";
import { MAX_AMOUNT_MINOR, SplitError } from "./errors";
import type { Minor } from "./types";

/** Strict integer string → bigint. */
export function toMinor(s: string): Minor {
  if (!/^-?\d+$/.test(s)) throw new Error(`Invalid minor amount: ${JSON.stringify(s)}`);
  return BigInt(s);
}

/** User-typed decimal ("12.3", " .5", "5.") → minor units, at most the currency's decimals. Maths is worked out exactly and rounded half-up once. */
export function parseMoney(raw: string, code: string): Minor {
  const { decimals } = getCurrency(code);
  // 0/3-decimal currencies keep a typed comma: before exactly 3 digits it groups thousands, else it's the decimal
  // mark (see sanitizeAmountInput). 2-decimal input never has one.
  const input = decimals === 2 ? raw.trim() : raw.trim().replace(/,(?=\d{3}(?!\d))/g, "").replace(/,/g, ".");
  if (/[-+*/x×÷()]/i.test(input)) return inRange(calc(input, decimals));
  const m = /^(\d*)(?:\.(\d*))?$/.exec(input);
  if (!m || !/\d/.test(input) || (m[2] ?? "").length > decimals) throw new Error(`Invalid amount: ${JSON.stringify(input)}`);
  return inRange(BigInt((m[1] || "0") + (m[2] ?? "").padEnd(decimals, "0")));
}

function inRange(minor: Minor): Minor {
  if (minor > MAX_AMOUNT_MINOR) throw new SplitError("AMOUNT_OUT_OF_RANGE");
  return minor;
}

/* "10+20", "(2+3)*4", "100/3", "1.5*3" in JPY: exact fractions in bigint (no floats), rounded half-up to the
   currency's minor unit once at the end. A recursive-descent parser, never eval. */
function calc(input: string, decimals: number): Minor {
  if (input.length > 200) throw new Error("Invalid amount: too long"); // bounds the recursion
  const toks = input.replace(/[x×]/gi, "*").replace(/÷/g, "/").match(/\d*\.\d+|\d+\.?|\S/g) ?? [];
  let i = 0;
  const bad = () => new Error(`Invalid amount: ${JSON.stringify(input)}`);
  type Q = [bigint, bigint]; // numerator, positive denominator
  const num = (): Q => {
    const t = toks[i++];
    if (t === "(") { const q = sum(); if (toks[i++] !== ")") throw bad(); return q; }
    if (!t || !/^\.?\d/.test(t)) throw bad();
    const [a, b = ""] = t.split(".");
    return [BigInt(a! + b), 10n ** BigInt(b.length)];
  };
  const prod = (): Q => {
    let [n, d] = num();
    while (toks[i] === "*" || toks[i] === "/") {
      const op = toks[i++];
      const [m, e] = num();
      if (op === "*") { n *= m; d *= e; }
      else { if (m === 0n) throw bad(); n *= e; d *= m; }
    }
    return d < 0n ? [-n, -d] : [n, d];
  };
  const sum = (): Q => {
    let [n, d] = prod();
    while (toks[i] === "+" || toks[i] === "-") {
      const op = toks[i++];
      const [m, e] = prod();
      n = n * e + (op === "+" ? m : -m) * d;
      d *= e;
    }
    return [n, d];
  };
  const [n, d] = sum();
  if (i !== toks.length || n < 0n) throw bad();
  return (n * 10n ** BigInt(decimals) * 2n + d) / (2n * d);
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
