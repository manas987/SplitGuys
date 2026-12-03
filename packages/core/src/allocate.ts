import { SplitError } from "./errors";
import type { Minor } from "./types";

export const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Largest-remainder split of `total` by integer weights; leftover ties go to the lowest userId. */
export function allocate(total: Minor, weights: { userId: string; weight: number }[]): Map<string, Minor> {
  if (total < 0n) throw new SplitError("NEGATIVE_AMOUNT", "total must be ≥ 0");
  for (const { weight } of weights) {
    if (!Number.isSafeInteger(weight)) throw new Error(`weight must be an integer: ${weight}`);
    if (weight < 0) throw new SplitError("NEGATIVE_AMOUNT", "weight must be ≥ 0");
  }
  const W = weights.reduce((s, x) => s + BigInt(x.weight), 0n);
  if (W === 0n) throw new SplitError("ZERO_SHARES");

  const rows = weights.map(({ userId, weight }) => {
    const p = total * BigInt(weight);
    return { userId, base: p / W, rem: p % W };
  });
  let left = total - rows.reduce((s, r) => s + r.base, 0n);
  rows.sort((a, b) => (a.rem === b.rem ? byId(a.userId, b.userId) : a.rem > b.rem ? -1 : 1));
  const out = new Map<string, Minor>();
  for (const r of rows) {
    out.set(r.userId, r.base + (left > 0n ? 1n : 0n));
    if (left > 0n) left--;
  }
  return out;
}
