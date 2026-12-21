import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { expenseInput as input, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { createExpense, deleteExpense } from "../Expenses/expensesService";
import { createPayment } from "../Payments/paymentsService";
import { deleteGroup } from "./groupsService";
import { groupDetail } from "./groupView";

beforeEach(resetDb);

test("group totals: per currency, expenses only (no payments, no deleted), my share = what I owe", async () => {
  const [a, b] = [await makeUser({ name: "Ann" }), await makeUser({ name: "Bob" })];
  const g = await makeGroup(a, [b]);
  const add = (currencyCode: string, amountMinor: string, owed: [string, string]) =>
    createExpense(pool(), a.id, input({ groupId: g.id, currencyCode, amountMinor, payers: [{ userId: b.id, amountMinor }],
      split: { type: "exact", entries: [{ userId: a.id, amountMinor: owed[0] }, { userId: b.id, amountMinor: owed[1] }] } }));
  await add("USD", "1000", ["300", "700"]);
  await add("USD", "500", ["0", "500"]);
  await add("INR", "9000", ["4500", "4500"]);
  const gone = await add("EUR", "100", ["50", "50"]);
  await deleteExpense(pool(), a.id, gone.id);
  await createPayment(pool(), a.id, { groupId: g.id, fromUserId: a.id, toUserId: b.id, amountMinor: 300n, currencyCode: "USD", date: "2026-12-01" });

  expect((await groupDetail(pool(), g.id, a.id)).totals).toEqual([
    { currencyCode: "INR", spentMinor: "9000", myShareMinor: "4500" },
    { currencyCode: "USD", spentMinor: "1500", myShareMinor: "300" },
  ]);
  expect((await groupDetail(pool(), g.id, b.id)).totals[1]).toEqual({ currencyCode: "USD", spentMinor: "1500", myShareMinor: "1200" });
});

test("group totals: empty group and deleted group → []", async () => {
  const a = await makeUser();
  const g = await makeGroup(a, [await makeUser()]);
  expect((await groupDetail(pool(), g.id, a.id)).totals).toEqual([]);
  await deleteGroup(pool(), a.id, g.id);
  expect((await groupDetail(pool(), g.id, a.id)).totals).toEqual([]);
});
