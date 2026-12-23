import { describe, expect, test } from "bun:test";
import { parseMoney } from "./money";
import { countPending, minusPending, groupSettleDebts, mineFirst, sanitizeAmountInput, settleAmount } from "./settle";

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
  expect(sanitizeAmountInput("1,000", "1,00", "KWD")).toBe("1,000"); // kept; parseMoney reads it as 1000
  expect(sanitizeAmountInput("1,000", "1,00", "JPY")).toBe("1,000");
  expect(sanitizeAmountInput("1,5", "1")).toBe("1.5"); // no currency: old behaviour
});

test("hunt #6: payments still waiting to sync come off their debt; a fully covered debt is gone", () => {
  const d = (to: string, amountMinor: string) => ({ groupId: "g", fromUserId: "me", toUserId: to, currencyCode: "USD", amountMinor });
  const pending = [{ groupId: "g", userIds: ["me", "al"], currencyCode: "USD", amountMinor: "400" }, { groupId: "g", userIds: ["me", "bo"], currencyCode: "USD", amountMinor: "900" }];
  expect(minusPending([d("al", "1000"), d("bo", "900"), d("cy", "100")], pending)).toEqual([d("al", "600"), d("cy", "100")]);
  expect(minusPending([d("al", "1000")], [{ ...pending[0]!, currencyCode: "EUR" }])).toEqual([d("al", "1000")]); // other currency
});

test("hunt #8: a typed comma is a decimal in 0/3-decimal currencies; a pasted thousands group still is one", () => {
  expect(sanitizeAmountInput("1,5", "1", "KWD")).toBe("1,5"); // parseMoney: 1.5, not 15
  expect(sanitizeAmountInput("12,345,678", "", "JPY")).toBe("12,345,678");
  expect(sanitizeAmountInput("1,2,", "1,2", "KWD")).toBe("1,2,"); // shape only; parseMoney rejects it
  expect(sanitizeAmountInput("1,5.3", "1,5", "KWD")).toBe("1,5"); // no dot after a comma
  expect(sanitizeAmountInput("1,50", "1,5", "USD")).toBe("1.50"); // 2-decimal currencies unchanged
});

test("review: typing 1,000 in KWD key by key is 1000 dinars, not 1; 1,5 is still 1.5", () => {
  let v = "";
  for (const k of "1,000") v = sanitizeAmountInput(v + k, v, "KWD");
  expect(parseMoney(v, "KWD")).toBe(1000000n);
  v = "";
  for (const k of "1,5") v = sanitizeAmountInput(v + k, v, "KWD");
  expect(parseMoney(v, "KWD")).toBe(1500n);
  v = "";
  for (const k of "1,000") v = sanitizeAmountInput(v + k, v, "JPY");
  expect(parseMoney(v, "JPY")).toBe(1000n);
  expect(parseMoney("12,345,678", "JPY")).toBe(12345678n);
  expect(parseMoney("2,5+1,000", "KWD")).toBe(1002500n);
});

test("review: a failed payment is not counted as paid; one still sending is", () => {
  const d = { groupId: "g", fromUserId: "me", toUserId: "al", currencyCode: "USD", amountMinor: "1000" };
  const p = { groupId: "g", userIds: ["me", "al"], currencyCode: "USD", amountMinor: "1000" };
  expect(minusPending([d], [{ ...p, failed: "Server error" }])).toEqual([d]);
  expect(minusPending([d], [p])).toEqual([]);
});

test("B-116: a queued payment the server already has (its id in recorded) isn't taken off again", () => {
  const d = { groupId: "g", fromUserId: "me", toUserId: "al", currencyCode: "USD", amountMinor: "600" }; // 1000 less my 400, already in
  const noId = { groupId: "g", userIds: ["me", "al"], currencyCode: "USD", amountMinor: "400" };
  const p = { ...noId, id: "p1" };
  const left = [{ ...d, amountMinor: "200" }];
  expect(minusPending([d], [p], ["p1"])).toEqual([d]);
  expect(minusPending([d], [{ ...p, id: "P1" }], ["p1"])).toEqual([d]); // compared lowercased, as the server stores ids
  expect(minusPending([d], [p], ["p2"])).toEqual(left); // not recorded yet: still on its way
  expect(minusPending([d], [noId], ["p1"])).toEqual(left); // no id (an old queue): as before
  expect(minusPending([d], [p])).toEqual(left); // no list (an old server or cache): as before
});

test("B-116: countPending counts only the queued payments minusPending takes off these debts", () => {
  const d = { groupId: "g", fromUserId: "me", toUserId: "al", currencyCode: "USD", amountMinor: "600" };
  const p = { id: "p1", groupId: "g", userIds: ["me", "al"], currencyCode: "USD", amountMinor: "400" };
  expect(countPending([d], [p, { ...p, id: "p2" }])).toBe(2);
  expect(countPending([d], [p, { ...p, id: "p2" }], ["p1"])).toBe(1); // the server has p1
  expect(countPending([d], [{ ...p, failed: "Server error" }])).toBe(0);
  expect(countPending([d], [{ ...p, groupId: "h" }])).toBe(0); // another group's debt
  expect(countPending([], [p])).toBe(0);
});
