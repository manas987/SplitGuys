import { expect, test } from "bun:test";
import { friendDebts, myDebts, paymentBody, pickDebt } from "./settle";

const d = (fromUserId: string, toUserId: string, amountMinor = "500", currencyCode = "USD") => ({ fromUserId, toUserId, currencyCode, amountMinor });

test("myDebts keeps only debts involving me, mine-to-pay first", () => {
  expect(myDebts([d("b", "c"), d("b", "me"), d("me", "c")], "me")).toEqual([d("me", "c"), d("b", "me")]);
});

test("friendDebts turns signed balances into directed debts (+ = they owe me)", () => {
  expect(friendDebts("f", "me", [{ currencyCode: "USD", amountMinor: "700" }, { currencyCode: "EUR", amountMinor: "-300" }, { currencyCode: "INR", amountMinor: "0" }]))
    .toEqual([d("f", "me", "700"), d("me", "f", "300", "EUR")]);
});

test("paymentBody parses the edited amount and keeps direction", () => {
  expect(paymentBody(d("me", "c"), "4.5", "g1", "2026-12-01")).toEqual({
    ok: true,
    body: { groupId: "g1", fromUserId: "me", toUserId: "c", amountMinor: "450", currencyCode: "USD", date: "2026-12-01" },
  });
  expect(paymentBody(d("me", "c"), "0", null, "2026-12-01")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(paymentBody(d("me", "c"), "x", null, "2026-12-01")).toEqual({ ok: false, error: "Enter a valid amount" });
});

test("pickDebt finds the preselected debt by from/to/currency", () => {
  const ds = [{ fromUserId: "a", toUserId: "b", currencyCode: "USD", amountMinor: "5" }, { fromUserId: "a", toUserId: "b", currencyCode: "INR", amountMinor: "9" }];
  expect(pickDebt(ds, { from: "a", to: "b", currency: "INR" })).toBe(ds[1]!);
  expect(pickDebt(ds, { from: "b", to: "a", currency: "INR" })).toBeNull();
  expect(pickDebt(ds, {})).toBeNull();
});
