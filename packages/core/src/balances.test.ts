import { describe, expect, test } from "bun:test";
import { friendBalances, groupBalances, netByCurrency, totals } from "./balances";
import { prng } from "./prng";
import { computeShares, paymentShares } from "./splits";
import type { Debt, Money } from "./types";

const eq = (currencyCode: string, amount: bigint, payer: string, userIds: string[]) => ({
  currencyCode,
  shares: computeShares({ amountMinor: amount, payers: [{ userId: payer, amountMinor: amount }], split: { type: "equal", userIds } }),
});
const pay = (currencyCode: string, from: string, to: string, amount: bigint) => ({ currencyCode, shares: paymentShares(from, to, amount) });
const m = (currencyCode: string, amountMinor: bigint): Money => ({ currencyCode, amountMinor });
const plain = <K, V>(x: Map<K, V>) => Object.fromEntries([...x].map(([k, v]) => [k, v instanceof Map ? Object.fromEntries(v) : v]));
const netsOf = (debts: Debt[], code: string) => {
  const out: Record<string, bigint> = {};
  for (const x of debts.filter((d) => d.currencyCode === code)) {
    out[x.fromUserId] = (out[x.fromUserId] ?? 0n) - x.amountMinor;
    out[x.toUserId] = (out[x.toUserId] ?? 0n) + x.amountMinor;
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== 0n).sort());
};

describe("empty", () => {
  test("all functions → empty", () => {
    expect(netByCurrency([]).size).toBe(0);
    expect(friendBalances([], "me").size).toBe(0);
    expect(totals(new Map())).toEqual([]);
    expect(groupBalances([], ["a", "b"], true)).toEqual({
      memberBalances: [{ userId: "a", balances: [] }, { userId: "b", balances: [] }],
      originalDebts: [],
      simplifiedDebts: [],
    });
  });
});

describe("netByCurrency", () => {
  test("USD and EUR kept separate", () => {
    const n = netByCurrency([eq("USD", 100n, "a", ["a", "b"]), eq("EUR", 60n, "b", ["a", "b"])]);
    expect(plain(n)).toEqual({ USD: { a: 50n, b: -50n }, EUR: { a: -30n, b: 30n } });
  });
  test("payment cancels an equal debt; zero balances and empty currencies omitted", () => {
    const n = netByCurrency([eq("USD", 100n, "a", ["a", "b"]), pay("USD", "b", "a", 50n)]);
    expect(n.size).toBe(0);
  });
});

describe("friendBalances", () => {
  test("+ = they owe me; currencies kept separate and sorted", () => {
    const f = friendBalances([eq("USD", 300n, "me", ["me", "b", "c"]), eq("EUR", 100n, "b", ["me", "b"])], "me");
    expect(plain(f)).toEqual({ b: [m("EUR", -50n), m("USD", 100n)], c: [m("USD", 100n)] });
  });
  test("across two groups + non-group sums correctly", () => {
    const g1 = eq("INR", 900n, "me", ["me", "bob", "carol"]); // bob owes me 300
    const g2 = eq("INR", 400n, "bob", ["me", "bob"]); // I owe bob 200
    const nonGroup = eq("INR", 1000n, "me", ["me", "bob"]); // bob owes me 500
    const unrelated = eq("INR", 50n, "carol", ["carol", "dave"]);
    expect(plain(friendBalances([g1, g2, nonGroup, unrelated], "me"))).toEqual({ bob: [m("INR", 600n)], carol: [m("INR", 300n)] });
  });
  test("settled friend is omitted", () => {
    const f = friendBalances([eq("USD", 100n, "me", ["me", "b"]), pay("USD", "b", "me", 50n)], "me");
    expect(f.size).toBe(0);
  });
  test("multi-payer attribution follows greedy match inside the expense", () => {
    const shares = computeShares({
      amountMinor: 90n,
      payers: [{ userId: "me", amountMinor: 60n }, { userId: "b", amountMinor: 30n }],
      split: { type: "equal", userIds: ["me", "b", "c"] },
    });
    expect(plain(friendBalances([{ currencyCode: "USD", shares }], "me"))).toEqual({ c: [m("USD", 30n)] });
  });
});

describe("totals", () => {
  test("per currency owed/owe/net", () => {
    const f = new Map([["b", [m("USD", 100n), m("EUR", -40n)]], ["c", [m("USD", -30n)]]]);
    expect(totals(f)).toEqual([
      { currencyCode: "EUR", owedToMeMinor: 0n, iOweMinor: 40n, netMinor: -40n },
      { currencyCode: "USD", owedToMeMinor: 100n, iOweMinor: 30n, netMinor: 70n },
    ]);
  });
});

describe("groupBalances", () => {
  const exps = [eq("USD", 300n, "a", ["a", "b", "c"]), eq("USD", 300n, "b", ["a", "b", "c"]), eq("USD", 90n, "c", ["c", "d"]), eq("EUR", 20n, "d", ["a", "d"])];
  test("member balances per currency, nets sum to 0n per currency", () => {
    const g = groupBalances(exps, ["d", "c", "b", "a"], true);
    expect(g.memberBalances).toEqual([
      { userId: "a", balances: [m("EUR", -10n), m("USD", 100n)] },
      { userId: "b", balances: [m("USD", 100n)] },
      { userId: "c", balances: [m("USD", -155n)] },
      { userId: "d", balances: [m("EUR", 10n), m("USD", -45n)] },
    ]);
    for (const n of netByCurrency(exps).values()) expect([...n.values()].reduce((s, v) => s + v, 0n)).toBe(0n);
  });
  test("simplify=false → simplifiedDebts equals originalDebts", () => {
    const g = groupBalances(exps, ["a", "b", "c", "d"], false);
    expect(g.simplifiedDebts).toEqual(g.originalDebts);
  });
  test("simplify collapses a chain b→a, c→b into c→a", () => {
    const g = groupBalances([eq("USD", 20n, "a", ["a", "b"]), eq("USD", 20n, "b", ["b", "c"])], ["a", "b", "c"], true);
    expect(g.originalDebts).toHaveLength(2);
    expect(g.simplifiedDebts).toEqual([{ fromUserId: "c", toUserId: "a", currencyCode: "USD", amountMinor: 10n }]);
  });
  test("property: originalDebts nets = simplifiedDebts nets = netByCurrency (150 seeded groups)", () => {
    const r = prng(99);
    for (let k = 0; k < 150; k++) {
      const members = Array.from({ length: r.int(2, 8) }, (_, i) => "m" + i);
      const expenses = Array.from({ length: r.int(1, 12) }, () => {
        const code = r.next() < 0.5 ? "USD" : "EUR";
        const part = r.shuffle(members).slice(0, r.int(1, members.length));
        return eq(code, BigInt(r.int(1, 1e6)), members[r.int(0, members.length - 1)]!, part);
      });
      const g = groupBalances(expenses, members, true);
      const nets = netByCurrency(expenses);
      for (const code of ["USD", "EUR"]) {
        const want = Object.fromEntries([...(nets.get(code) ?? new Map())].sort());
        expect(netsOf(g.originalDebts, code)).toEqual(want);
        expect(netsOf(g.simplifiedDebts, code)).toEqual(want);
        const fromMembers = g.memberBalances.flatMap((b) => b.balances.filter((x) => x.currencyCode === code).map((x) => [b.userId, x.amountMinor]));
        expect(Object.fromEntries(fromMembers)).toEqual(want);
      }
    }
  });
});
