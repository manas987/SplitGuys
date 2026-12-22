import { expect, test } from "bun:test";
import { buildExpenseInput, type ExpenseLike, formFromExpense, freshIdOnChange, hasKeptPayers } from "./expenseForm";
import { debtKey, selectDebt } from "./settle";

const payers = [{ userId: "a", amountMinor: "600" }, { userId: "b", amountMinor: "400" }];
const split = { type: "exact" as const, entries: [{ userId: "a", amountMinor: "500" }, { userId: "b", amountMinor: "500" }] };
const imported: ExpenseLike = {
  groupId: "g", description: "Dinner", details: null, category: "general", amountMinor: "1000", currencyCode: "USD", date: "2026-12-01",
  shares: [], splitInput: { payers, split }, updatedAt: "2026-12-01T10:00:00.000001+00:00",
};
const body = (patch: object) => {
  const r = buildExpenseInput({ ...formFromExpense(imported, ["a", "b"]), ...patch });
  if (!r.ok) throw new Error(r.code);
  return r.body;
};

test("editing only the text of a multi-payer expense keeps its payers; changing money makes it one payer", () => {
  expect(body({ description: "Renamed", details: "x", category: "food", date: "2026-12-02" }).payers).toEqual(payers);
  expect(body({ description: "Renamed" }).split).toEqual(split);
  expect(body({ payer: "b" }).payers).toEqual([{ userId: "b", amountMinor: "1000" }]);
  expect(body({ amount: "20", splitType: "equal", included: ["a", "b"] }).payers).toEqual([{ userId: "a", amountMinor: "2000" }]);
  expect(hasKeptPayers(formFromExpense(imported, ["a", "b"]))).toBe(true);
});

test("an edit says which version it started from", () => {
  expect(body({}).baseUpdatedAt).toBe(imported.updatedAt);
});

test("a create id stays for an identical re-send and changes once the fields do", () => {
  let n = 0;
  const idFor = freshIdOnChange(() => `id${++n}`);
  expect([idFor({ a: 1 }), idFor({ a: 1 }), idFor({ a: 2 })]).toEqual(["id1", "id1", "id2"]);
});

const d = (from: string, to: string) => ({ groupId: "g", fromUserId: from, toUserId: to, currencyCode: "USD", amountMinor: "100" });

test("the chosen debt is found by identity and never swapped for another person", () => {
  const first = selectDebt([d("me", "a"), d("me", "b")], null);
  expect(first).toMatchObject({ debt: d("me", "a"), gone: false });
  expect(selectDebt([d("me", "b")], first.key)).toEqual({ key: debtKey(d("me", "a")), debt: null, gone: true });
});

test("a preset that is already settled selects nobody; a friend page preset matches without a group", () => {
  const preset = { from: "me", to: "b", currency: "USD", groupId: null };
  expect(selectDebt([d("me", "a"), d("me", "b")], null, preset).debt).toEqual(d("me", "b"));
  expect(selectDebt([d("me", "a")], null, preset)).toEqual({ key: null, debt: null, gone: true });
});
