import { describe, expect, test } from "bun:test";
import { prng } from "./prng";
import { computeShares, paymentShares, splitAdjustment, splitEqual, splitExact, splitPercent, splitShares } from "./splits";
import type { ExpenseCalcInput, SplitInput } from "./types";

const err = (code: string) => expect.objectContaining({ code });
const obj = (m: Map<string, bigint>) => Object.fromEntries(m);
const one = (amountMinor: bigint, split: SplitInput, payer = "a"): ExpenseCalcInput => ({
  amountMinor,
  payers: [{ userId: payer, amountMinor }],
  split,
});
const owed = (input: ExpenseCalcInput) => Object.fromEntries(computeShares(input).map((s) => [s.userId, s.owedMinor]));

describe("equal", () => {
  test("1000n/3 → 334,333,333 (lowest ids get the extra)", () =>
    expect(obj(splitEqual(1000n, ["c", "a", "b"]))).toEqual({ a: 334n, b: 333n, c: 333n }));
  test("1n/3 → 1,0,0 and zero/zero users dropped", () => {
    const shares = computeShares(one(1n, { type: "equal", userIds: ["b", "c", "a"] }, "b"));
    expect(shares).toEqual([
      { userId: "a", paidMinor: 0n, owedMinor: 1n },
      { userId: "b", paidMinor: 1n, owedMinor: 0n },
    ]);
  });
  test("single participant owes all", () => expect(owed(one(500n, { type: "equal", userIds: ["b"] }))).toEqual({ a: 0n, b: 500n }));
  test("empty participants → NO_PARTICIPANTS", () =>
    expect(() => computeShares(one(5n, { type: "equal", userIds: [] }))).toThrow(err("NO_PARTICIPANTS")));
});

describe("exact", () => {
  test("sum ≠ total → EXACT_SUM_MISMATCH", () =>
    expect(() => splitExact(100n, [{ userId: "a", amountMinor: 60n }, { userId: "b", amountMinor: 30n }])).toThrow(err("EXACT_SUM_MISMATCH")));
  test("zero allowed for a listed user", () =>
    expect(obj(splitExact(100n, [{ userId: "a", amountMinor: 100n }, { userId: "b", amountMinor: 0n }]))).toEqual({ a: 100n, b: 0n }));
  test("negative entry → NEGATIVE_AMOUNT", () =>
    expect(() => splitExact(100n, [{ userId: "a", amountMinor: 110n }, { userId: "b", amountMinor: -10n }])).toThrow(err("NEGATIVE_AMOUNT")));
});

describe("percent", () => {
  const p = (...bps: number[]) => bps.map((basisPoints, i) => ({ userId: "u" + i, basisPoints }));
  test("[3333,3333,3334] of 100n → 33/33/34", () => expect(obj(splitPercent(100n, p(3333, 3333, 3334)))).toEqual({ u0: 33n, u1: 33n, u2: 34n }));
  test("Σ exactly total on awkward amounts", () => {
    const m = splitPercent(101n, p(3333, 3333, 3334));
    expect([...m.values()].reduce((s, v) => s + v, 0n)).toBe(101n);
  });
  test("Σbp ≠ 10000 → PERCENT_NOT_100", () => {
    expect(() => splitPercent(100n, p(5000, 4999))).toThrow(err("PERCENT_NOT_100"));
    expect(() => splitPercent(100n, p(5000, 5001))).toThrow(err("PERCENT_NOT_100"));
  });
});

describe("shares", () => {
  const s = (...xs: number[]) => xs.map((shares, i) => ({ userId: "u" + i, shares }));
  test("[2,1] of 300n → 200/100", () => expect(obj(splitShares(300n, s(2, 1)))).toEqual({ u0: 200n, u1: 100n }));
  test("[2,1] of 100n → 67/33", () => expect(obj(splitShares(100n, s(2, 1)))).toEqual({ u0: 67n, u1: 33n }));
  test("all zero → ZERO_SHARES", () => expect(() => splitShares(100n, s(0, 0))).toThrow(err("ZERO_SHARES")));
});

describe("adjustment", () => {
  const a = (...xs: [string, bigint][]) => xs.map(([userId, adjustmentMinor]) => ({ userId, adjustmentMinor }));
  test("total 1000, {A:+100}, 3 people → 400/300/300", () =>
    expect(obj(splitAdjustment(1000n, a(["A", 100n], ["B", 0n], ["C", 0n])))).toEqual({ A: 400n, B: 300n, C: 300n }));
  test("rest remainder goes to lowest ids", () =>
    expect(obj(splitAdjustment(101n, a(["A", 0n], ["B", 0n], ["C", 1n])))).toEqual({ A: 34n, B: 33n, C: 34n }));
  test("rest < 0 → ADJUSTMENT_EXCEEDS_TOTAL", () =>
    expect(() => splitAdjustment(100n, a(["A", 60n], ["B", 50n]))).toThrow(err("ADJUSTMENT_EXCEEDS_TOTAL")));
  test("negative adjustment lowering someone below 0 → NEGATIVE_AMOUNT", () =>
    expect(() => splitAdjustment(100n, a(["A", -200n], ["B", 0n]))).toThrow(err("NEGATIVE_AMOUNT")));
  test("negative adjustment within bounds", () =>
    expect(obj(splitAdjustment(100n, a(["A", -10n], ["B", 0n])))).toEqual({ A: 45n, B: 55n }));
});

describe("payers and validation", () => {
  const eq: SplitInput = { type: "equal", userIds: ["a", "b"] };
  test("multiple payers summing to total", () => {
    const shares = computeShares({ amountMinor: 100n, payers: [{ userId: "a", amountMinor: 60n }, { userId: "b", amountMinor: 40n }], split: eq });
    expect(shares).toEqual([
      { userId: "a", paidMinor: 60n, owedMinor: 50n },
      { userId: "b", paidMinor: 40n, owedMinor: 50n },
    ]);
  });
  test("payer sum mismatch", () =>
    expect(() => computeShares({ amountMinor: 100n, payers: [{ userId: "a", amountMinor: 90n }], split: eq })).toThrow(err("PAYERS_SUM_MISMATCH")));
  test("no payers / only zero payers → NO_PAYERS", () => {
    expect(() => computeShares({ amountMinor: 100n, payers: [], split: eq })).toThrow(err("NO_PAYERS"));
    expect(() => computeShares({ amountMinor: 100n, payers: [{ userId: "a", amountMinor: 0n }], split: eq })).toThrow(err("NO_PAYERS"));
  });
  test("negative payer → NEGATIVE_AMOUNT", () =>
    expect(() =>
      computeShares({ amountMinor: 100n, payers: [{ userId: "a", amountMinor: 110n }, { userId: "b", amountMinor: -10n }], split: eq }),
    ).toThrow(err("NEGATIVE_AMOUNT")));
  test("duplicate user in payers or entries → DUPLICATE_USER", () => {
    expect(() => computeShares({ amountMinor: 100n, payers: [{ userId: "a", amountMinor: 50n }, { userId: "a", amountMinor: 50n }], split: eq })).toThrow(
      err("DUPLICATE_USER"),
    );
    expect(() => computeShares(one(100n, { type: "equal", userIds: ["a", "a"] }))).toThrow(err("DUPLICATE_USER"));
    expect(() => computeShares(one(100n, { type: "shares", entries: [{ userId: "b", shares: 1 }, { userId: "b", shares: 1 }] }))).toThrow(err("DUPLICATE_USER"));
  });
  test.each([0n, -1n, 100_000_000_001n])("amount %p → AMOUNT_OUT_OF_RANGE", (amt) =>
    expect(() => computeShares(one(amt, eq))).toThrow(err("AMOUNT_OUT_OF_RANGE")));
  test("amount 1e11 accepted", () => expect(computeShares(one(100_000_000_000n, eq))).toHaveLength(2));
});

describe("merge", () => {
  test("payer not a participant gets {paid, owed 0}; output sorted", () =>
    expect(computeShares(one(10n, { type: "equal", userIds: ["c", "b"] }, "z"))).toEqual([
      { userId: "b", paidMinor: 0n, owedMinor: 5n },
      { userId: "c", paidMinor: 0n, owedMinor: 5n },
      { userId: "z", paidMinor: 10n, owedMinor: 0n },
    ]));
  test("zero-amount payer who is not a participant is dropped", () => {
    const s = computeShares({ amountMinor: 10n, payers: [{ userId: "a", amountMinor: 10n }, { userId: "q", amountMinor: 0n }], split: { type: "equal", userIds: ["a"] } });
    expect(s).toEqual([{ userId: "a", paidMinor: 10n, owedMinor: 10n }]);
  });
  test("property: Σpaid = Σowed = amount over 200 seeded inputs, all five types", () => {
    const r = prng(7);
    const types = ["equal", "exact", "percent", "shares", "adjustment"] as const;
    for (let k = 0; k < 200; k++) {
      const amount = BigInt(r.int(1, 1e9));
      const users = r.shuffle(Array.from({ length: 10 }, (_, i) => "user-" + i)).slice(0, r.int(1, 8));
      const type = types[k % 5]!;
      const cuts = (n: number, total: bigint) => {
        const parts = Array.from({ length: n }, () => BigInt(r.int(0, 1000)));
        const sum = parts.reduce((s, x) => s + x, 0n) || 1n;
        const out = parts.map((x) => (total * x) / sum);
        out[0]! += total - out.reduce((s, x) => s + x, 0n);
        return out;
      };
      const payerIds = r.shuffle(users).slice(0, r.int(1, users.length));
      const payers = cuts(payerIds.length, amount).map((amountMinor, i) => ({ userId: payerIds[i]!, amountMinor }));
      if (payers.every((p) => p.amountMinor === 0n)) payers[0]!.amountMinor = amount;
      let split: SplitInput;
      if (type === "equal") split = { type, userIds: users };
      else if (type === "exact") split = { type, entries: cuts(users.length, amount).map((amountMinor, i) => ({ userId: users[i]!, amountMinor })) };
      else if (type === "percent") split = { type, entries: cuts(users.length, 10000n).map((bp, i) => ({ userId: users[i]!, basisPoints: Number(bp) })) };
      else if (type === "shares") split = { type, entries: users.map((userId, i) => ({ userId, shares: i === 0 ? r.int(1, 1000) : r.int(0, 1000) })) };
      else split = { type, entries: cuts(users.length, amount / 2n).map((adjustmentMinor, i) => ({ userId: users[i]!, adjustmentMinor })) };
      const shares = computeShares({ amountMinor: amount, payers, split });
      expect(shares.reduce((s, x) => s + x.paidMinor, 0n)).toBe(amount);
      expect(shares.reduce((s, x) => s + x.owedMinor, 0n)).toBe(amount);
      expect(shares.map((s) => s.userId)).toEqual([...shares.map((s) => s.userId)].sort());
      for (const s of shares) expect(s.paidMinor > 0n || s.owedMinor > 0n).toBe(true);
    }
  });
});

describe("payment", () => {
  test("paymentShares(from,to,a)", () =>
    expect(paymentShares("z", "a", 300n)).toEqual([
      { userId: "z", paidMinor: 300n, owedMinor: 0n },
      { userId: "a", paidMinor: 0n, owedMinor: 300n },
    ]));
  test("self-payment → DUPLICATE_USER; bad amount → AMOUNT_OUT_OF_RANGE", () => {
    expect(() => paymentShares("a", "a", 1n)).toThrow(err("DUPLICATE_USER"));
    expect(() => paymentShares("a", "b", 0n)).toThrow(err("AMOUNT_OUT_OF_RANGE"));
  });
});
