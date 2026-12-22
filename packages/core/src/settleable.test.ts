// The debts people can actually settle (hunt #2, #3, B9): one rule for the group page, friend page,
// payment cap, leave/remove and account deletion.
import { describe, expect, test } from "bun:test";
import { debtBalances, groupBalances, settleableDebts } from "./balances";
import { computeShares, paymentShares } from "./splits";

const eq = (amount: bigint, payer: string, userIds: string[]) => ({
  currencyCode: "USD",
  shares: computeShares({ amountMinor: amount, payers: [{ userId: payer, amountMinor: amount }], split: { type: "equal", userIds } }),
});
const pay = (from: string, to: string, amount: bigint) => ({ currencyCode: "USD", shares: paymentShares(from, to, amount) });
const d = (fromUserId: string, toUserId: string, amountMinor: bigint) => ({ fromUserId, toUserId, currencyCode: "USD", amountMinor });

// x owes a 5 and b owes x 5: x's net is zero, but x is in two pairwise debts.
const zeroNetMiddle = [eq(10n, "a", ["a", "x"]), eq(10n, "x", ["x", "b"])];

describe("settleableDebts", () => {
  test("simplify off: the pairwise debts, including those of a zero-net member", () => {
    expect(settleableDebts(zeroNetMiddle, ["a", "b", "x"], false)).toEqual([d("x", "a", 5n), d("b", "x", 5n)]);
  });
  test("simplify on: net debts", () => {
    expect(settleableDebts(zeroNetMiddle, ["a", "b", "x"], true)).toEqual([d("b", "a", 5n)]);
  });
  test("a pairwise debt with someone who left falls back to net debts, so it can still be paid", () => {
    expect(settleableDebts(zeroNetMiddle, ["a", "b"], false)).toEqual([d("b", "a", 5n)]);
  });
  test("everyone at zero: nothing to settle (a pairwise cycle, or settled via simplified payments)", () => {
    const settled = [...zeroNetMiddle, pay("b", "a", 5n)];
    expect(settleableDebts(settled, ["a", "b", "x"], false)).toEqual([]);
    expect(settleableDebts(settled, ["a", "b", "x"], true)).toEqual([]);
  });
  test("groupBalances.simplifiedDebts is the settleable list", () => {
    expect(groupBalances(zeroNetMiddle, ["a", "b"], false).simplifiedDebts).toEqual([d("b", "a", 5n)]);
  });
});

describe("debtBalances", () => {
  test("friend → balance with me (+ = they owe me)", () => {
    const b = debtBalances([d("x", "a", 5n), d("a", "y", 3n), d("x", "y", 9n)], "a");
    expect(Object.fromEntries(b)).toEqual({
      x: [{ currencyCode: "USD", amountMinor: 5n }],
      y: [{ currencyCode: "USD", amountMinor: -3n }],
    });
  });
});
