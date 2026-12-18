import { expect, test } from "bun:test";
import { myDebts, paymentBody, pickDebt } from "./settle";

const d = (fromUserId: string, toUserId: string, amountMinor = "500", currencyCode = "USD") => ({ fromUserId, toUserId, currencyCode, amountMinor });
const g = (groupId: string | null, x: ReturnType<typeof d>) => ({ groupId, ...x });

test("myDebts keeps only debts involving me, mine-to-pay first, tagged with the group", () => {
  expect(myDebts([d("b", "c"), d("b", "me"), d("me", "c")], "me", "g1")).toEqual([g("g1", d("me", "c")), g("g1", d("b", "me"))]);
});

test("paymentBody parses the edited amount, keeps direction and records it in the debt's group", () => {
  expect(paymentBody(g("g1", d("me", "c")), "4.5", "2026-12-01")).toEqual({
    ok: true,
    body: { groupId: "g1", fromUserId: "me", toUserId: "c", amountMinor: "450", currencyCode: "USD", date: "2026-12-01" },
  });
  expect(paymentBody(g(null, d("me", "c")), "0", "2026-12-01")).toEqual({ ok: false, error: "Enter a valid amount" });
  expect(paymentBody(g(null, d("me", "c")), "x", "2026-12-01")).toEqual({ ok: false, error: "Enter a valid amount" });
});

test("pickDebt finds the preselected debt by from/to/currency", () => {
  const ds = [{ fromUserId: "a", toUserId: "b", currencyCode: "USD", amountMinor: "5" }, { fromUserId: "a", toUserId: "b", currencyCode: "INR", amountMinor: "9" }];
  expect(pickDebt(ds, { from: "a", to: "b", currency: "INR" })).toBe(ds[1]!);
  expect(pickDebt(ds, { from: "b", to: "a", currency: "INR" })).toBeNull();
  expect(pickDebt(ds, {})).toBeNull();
});
