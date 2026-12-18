import { describe, expect, test } from "bun:test";
import { expenseDebts, friendSettleDebts, netOf, pairwiseDebts, simplifyDebts } from "./debts";
import { prng } from "./prng";
import { computeShares } from "./splits";
import type { Debt } from "./types";

const nets = (o: Record<string, bigint>) => new Map(Object.entries(o));
const d = (fromUserId: string, toUserId: string, amountMinor: bigint, currencyCode = "USD"): Debt => ({ fromUserId, toUserId, currencyCode, amountMinor });
const netsFrom = (debts: Debt[]) => {
  const m = new Map<string, bigint>();
  for (const x of debts) {
    m.set(x.fromUserId, (m.get(x.fromUserId) ?? 0n) - x.amountMinor);
    m.set(x.toUserId, (m.get(x.toUserId) ?? 0n) + x.amountMinor);
  }
  for (const [k, v] of m) if (v === 0n) m.delete(k);
  return m;
};
const sorted = (m: Map<string, bigint>) => [...m.entries()].sort();

describe("netOf", () => {
  test("paid − owed, zeros dropped", () => {
    const m = netOf([
      { userId: "a", paidMinor: 100n, owedMinor: 40n },
      { userId: "b", paidMinor: 0n, owedMinor: 60n },
      { userId: "c", paidMinor: 5n, owedMinor: 5n },
    ]);
    expect(sorted(m)).toEqual([["a", 60n], ["b", -60n]]);
  });
});

describe("expenseDebts", () => {
  test("single payer 3-way equal → two debts to payer", () => {
    const shares = computeShares({ amountMinor: 900n, payers: [{ userId: "a", amountMinor: 900n }], split: { type: "equal", userIds: ["a", "b", "c"] } });
    expect(expenseDebts(shares, "INR")).toEqual([d("b", "a", 300n, "INR"), d("c", "a", 300n, "INR")]);
  });
  test("multi-payer A paid 60, B 40, owed 50/50 → B→A 10", () => {
    const shares = computeShares({
      amountMinor: 100n,
      payers: [{ userId: "A", amountMinor: 60n }, { userId: "B", amountMinor: 40n }],
      split: { type: "equal", userIds: ["A", "B"] },
    });
    expect(expenseDebts(shares, "USD")).toEqual([d("B", "A", 10n)]);
  });
  test("payer paid exactly their share → no debts", () =>
    expect(expenseDebts([{ userId: "a", paidMinor: 10n, owedMinor: 10n }], "USD")).toEqual([]));
});

describe("simplifyDebts", () => {
  test("nets {A:+50,B:-30,C:-20} → 2 debts", () =>
    expect(simplifyDebts(nets({ A: 50n, B: -30n, C: -20n }), "USD")).toEqual([d("B", "A", 30n), d("C", "A", 20n)]));
  test("cyclic A→B→C→A equal → zero debts", () => {
    const cycle = [d("A", "B", 10n), d("B", "C", 10n), d("C", "A", 10n)];
    expect(simplifyDebts(netsFrom(cycle), "USD")).toEqual([]);
  });
  test("ties broken by lowest userId", () =>
    expect(simplifyDebts(nets({ y: 10n, x: 10n, q: -10n, p: -10n }), "USD")).toEqual([d("p", "x", 10n), d("q", "y", 10n)]));
  test("empty and all-zero nets → []", () => {
    expect(simplifyDebts(new Map(), "USD")).toEqual([]);
    expect(simplifyDebts(nets({ a: 0n, b: 0n }), "USD")).toEqual([]);
  });
  test("nets not summing to 0 throws", () => expect(() => simplifyDebts(nets({ A: 10n, B: -9n }), "USD")).toThrow());
  test("property: nets preserved exactly, amounts > 0, count ≤ n−1, input-order independent (300 seeded)", () => {
    const r = prng(1234);
    for (let k = 0; k < 300; k++) {
      const n = r.int(2, 15);
      const m = new Map<string, bigint>();
      let total = 0n;
      for (let i = 0; i < n - 1; i++) {
        const v = BigInt(r.int(-1e6, 1e6)) * BigInt(r.int(1, 1e5));
        m.set("u" + r.int(0, 99) + "-" + i, v);
        total += v;
      }
      m.set("last", -total);
      const out = simplifyDebts(m, "EUR");
      for (const x of out) {
        expect(x.amountMinor > 0n).toBe(true);
        expect(x.currencyCode).toBe("EUR");
      }
      const expected = new Map([...m].filter(([, v]) => v !== 0n));
      expect(sorted(netsFrom(out))).toEqual(sorted(expected));
      expect(out.length).toBeLessThanOrEqual(Math.max(0, expected.size - 1));
      expect(simplifyDebts(new Map(r.shuffle([...m])), "EUR")).toEqual(out);
    }
  });
});

describe("pairwiseDebts", () => {
  test("A→B 10 + B→A 4 → A→B 6", () => expect(pairwiseDebts([d("A", "B", 10n), d("B", "A", 4n)])).toEqual([d("A", "B", 6n)]));
  test("same direction sums; equal opposite cancels to nothing", () => {
    expect(pairwiseDebts([d("A", "B", 10n), d("A", "B", 5n)])).toEqual([d("A", "B", 15n)]);
    expect(pairwiseDebts([d("A", "B", 7n), d("B", "A", 7n)])).toEqual([]);
  });
  test("reverse wins when larger", () => expect(pairwiseDebts([d("A", "B", 3n), d("B", "A", 8n)])).toEqual([d("B", "A", 5n)]));
  test("different currencies never combined", () =>
    expect(pairwiseDebts([d("A", "B", 10n, "USD"), d("B", "A", 4n, "EUR")])).toEqual([d("B", "A", 4n, "EUR"), d("A", "B", 10n, "USD")]));
  test("empty → []", () => expect(pairwiseDebts([])).toEqual([]));
});

test("friendSettleDebts: a friend's balance per group (+ = they owe me) → directed debts tagged with that group", () => {
  const groups = [
    { groupId: "trip", balances: [{ currencyCode: "USD", amountMinor: "700" }, { currencyCode: "INR", amountMinor: "0" }] },
    { groupId: null, balances: [{ currencyCode: "EUR", amountMinor: "-300" }] },
  ];
  expect(friendSettleDebts("f", "me", groups)).toEqual([
    { groupId: "trip", fromUserId: "f", toUserId: "me", currencyCode: "USD", amountMinor: "700" },
    { groupId: null, fromUserId: "me", toUserId: "f", currencyCode: "EUR", amountMinor: "300" },
  ]);
});
