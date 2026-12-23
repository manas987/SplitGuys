import { describe, expect, test } from "bun:test";
import { minusPending, groupSettleDebts, mineFirst, sanitizeAmountInput, settleAmount } from "./settle";

test("settleAmount allows partial payments and says what's still owed", () => {
  expect(settleAmount("4.5", 1000n, "USD")).toEqual({ ok: true, minor: 450n, rest: 550n });
  expect(settleAmount(" 10 ", 1000n, "USD")).toEqual({ ok: true, minor: 1000n, rest: 0n });
  expect(settleAmount("5+5", 1000n, "USD")).toEqual({ ok: true, minor: 1000n, rest: 0n });
});

test("settleAmount refuses empty, zero, junk and paying more than owed (no advances)", () => {
  expect(settleAmount("", 1000n, "USD")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(settleAmount("0", 1000n, "USD")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(settleAmount("x", 1000n, "USD")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(settleAmount("10.01", 1000n, "USD")).toEqual({ ok: false, error: "That's more than the $10.00 owed" });
});

test("sanitizeAmountInput keeps digits, one dot per number and maths; comma becomes dot", () => {
  expect(sanitizeAmountInput("12.5", "12.")).toBe("12.5");
  expect(sanitizeAmountInput("12,5", "12")).toBe("12.5");
  expect(sanitizeAmountInput("Lunch", "")).toBe("");
  expect(sanitizeAmountInput("1.2.3", "1.2")).toBe("1.2");
  expect(sanitizeAmountInput("10+2,5*2", "")).toBe("10+2.5*2");
  expect(sanitizeAmountInput("(1 x 2)/3-1", "")).toBe("(1 x 2)/3-1");
  expect(sanitizeAmountInput("1+1.2.3", "1+1.2")).toBe("1+1.2");
  expect(sanitizeAmountInput(".5", "")).toBe(".5");
});

describe("groupSettleDebts", () => {
  const d = (fromUserId: string, toUserId: string) => ({ fromUserId, toUserId, currencyCode: "USD", amountMinor: "100" });
  test("only settleable debts involving me (simplifiedDebts, whatever simplify says), mine-to-pay first, tagged", () => {
    const g = { id: "g1", simplifyDebts: false, originalDebts: [d("x", "me")], simplifiedDebts: [d("b", "c"), d("b", "me"), d("me", "c")] };
    expect(groupSettleDebts(g, "me")).toEqual([{ groupId: "g1", ...d("me", "c") }, { groupId: "g1", ...d("b", "me") }]);
    expect(groupSettleDebts({ ...g, simplifyDebts: true }, "me")).toEqual(groupSettleDebts(g, "me"));
  });
  test("mineFirst orders debts I owe before ones owed to me, keeping order otherwise", () => {
    expect(mineFirst([d("b", "me"), d("me", "c"), d("x", "me")], "me")).toEqual([d("me", "c"), d("b", "me"), d("x", "me")]);
  });
});

test("audit: comma is a decimal mark only for 2-decimal currencies; a thousands separator elsewhere", () => {
  expect(sanitizeAmountInput("1,5", "1", "USD")).toBe("1.5");
  expect(sanitizeAmountInput("1,000", "1,00", "KWD")).toBe("1000");
  expect(sanitizeAmountInput("1,000", "1,00", "JPY")).toBe("1000");
  expect(sanitizeAmountInput("1,5", "1")).toBe("1.5"); // no currency: old behaviour
});

test("hunt #6: payments still waiting to sync come off their debt; a fully covered debt is gone", () => {
  const d = (to: string, amountMinor: string) => ({ groupId: "g", fromUserId: "me", toUserId: to, currencyCode: "USD", amountMinor });
  const pending = [{ groupId: "g", userIds: ["me", "al"], currencyCode: "USD", amountMinor: "400" }, { groupId: "g", userIds: ["me", "bo"], currencyCode: "USD", amountMinor: "900" }];
  expect(minusPending([d("al", "1000"), d("bo", "900"), d("cy", "100")], pending)).toEqual([d("al", "600"), d("cy", "100")]);
  expect(minusPending([d("al", "1000")], [{ ...pending[0]!, currencyCode: "EUR" }])).toEqual([d("al", "1000")]); // other currency
});

test("hunt #8: a typed comma is a decimal in 0/3-decimal currencies; a pasted thousands group still is one", () => {
  expect(sanitizeAmountInput("1,5", "1", "KWD")).toBe("1.5"); // was "15": 10× the money
  expect(sanitizeAmountInput("1,500", "", "JPY")).toBe("1500"); // pasted grouping
  expect(sanitizeAmountInput("12,345,678", "", "JPY")).toBe("12345678");
  expect(sanitizeAmountInput("1,", "1", "KWD")).toBe("1.");
  expect(sanitizeAmountInput("1,50", "1,5", "USD")).toBe("1.50"); // 2-decimal currencies unchanged
});
