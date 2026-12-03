import { expect, test } from "bun:test";
import { allocate } from "./allocate";
import { SplitError } from "./errors";
import { prng } from "./prng";

const w = (...ws: number[]) => ws.map((weight, i) => ({ userId: "u" + i, weight }));
const vals = (m: Map<string, bigint>) => [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v);

test("[1,1,1] of 100n → 34/33/33", () => expect(vals(allocate(100n, w(1, 1, 1)))).toEqual([34n, 33n, 33n]));
test("[1,1,1] of 2n → 1/1/0 by id", () => expect(vals(allocate(2n, w(1, 1, 1)))).toEqual([1n, 1n, 0n]));
test("largest remainder wins over id", () => {
  // 10 * [1,2] / 3 → 3.33 / 6.67: the leftover goes to u1 (remainder 2) not u0 (remainder 1)
  expect(vals(allocate(10n, w(1, 2)))).toEqual([3n, 7n]);
});
test("zero weight gets 0n and is present", () => {
  const m = allocate(10n, w(0, 1));
  expect(m.get("u0")).toBe(0n);
  expect(m.get("u1")).toBe(10n);
});
test("all-zero weights throw ZERO_SHARES", () => {
  expect(() => allocate(10n, w(0, 0))).toThrow(SplitError);
  expect(() => allocate(10n, [])).toThrow(expect.objectContaining({ code: "ZERO_SHARES" }));
});
test("zero total → all zeros", () => expect(vals(allocate(0n, w(1, 2)))).toEqual([0n, 0n]));
test("reordered input ⇒ identical map", () => {
  const ws = w(3, 1, 1, 2, 0);
  const a = allocate(7n, ws);
  const b = allocate(7n, [...ws].reverse());
  expect([...b.entries()].sort()).toEqual([...a.entries()].sort());
});
test("tie-break ignores input order (ids compared as strings)", () => {
  const ws = [{ userId: "b", weight: 1 }, { userId: "a", weight: 1 }, { userId: "c", weight: 1 }];
  const m = allocate(1n, ws);
  expect(m.get("a")).toBe(1n);
  expect(m.get("b")).toBe(0n);
});
test("total 1e11 with weights up to 10000 is exact", () => {
  const m = allocate(100_000_000_000n, w(3333, 3333, 3334));
  expect(vals(m)).toEqual([33_330_000_000n, 33_330_000_000n, 33_340_000_000n]);
  const odd = allocate(100_000_000_001n, w(10000, 1, 9999));
  expect([...odd.values()].reduce((s, v) => s + v, 0n)).toBe(100_000_000_001n);
});
test("property: Σ = total and each share within 1 of exact (500 seeded cases)", () => {
  const r = prng(42);
  for (let k = 0; k < 500; k++) {
    const n = r.int(1, 12);
    const ws = Array.from({ length: n }, (_, i) => ({ userId: "u" + r.int(0, 999) + "_" + i, weight: r.int(0, 10000) }));
    if (ws.every((x) => x.weight === 0)) ws[0]!.weight = 1;
    const total = BigInt(r.int(0, 1e9)) * BigInt(r.int(1, 100));
    const m = allocate(total, ws);
    expect([...m.values()].reduce((s, v) => s + v, 0n)).toBe(total);
    const W = BigInt(ws.reduce((s, x) => s + x.weight, 0));
    for (const x of ws) {
      const floor = (total * BigInt(x.weight)) / W;
      const got = m.get(x.userId)!;
      expect(got === floor || got === floor + 1n).toBe(true);
    }
  }
});
test("negative total or weight, or non-integer weight → NEGATIVE_AMOUNT/ZERO_SHARES guard", () => {
  expect(() => allocate(-1n, w(1))).toThrow(expect.objectContaining({ code: "NEGATIVE_AMOUNT" }));
  expect(() => allocate(1n, w(-1, 2))).toThrow(expect.objectContaining({ code: "NEGATIVE_AMOUNT" }));
  expect(() => allocate(1n, w(1.5))).toThrow();
});
