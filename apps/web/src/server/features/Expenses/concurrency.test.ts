// B-38 (stale edits), B-39 (multi-payer edits), B-42 (a replayed create id with different fields).
import { beforeEach, expect, test } from "bun:test";
import { ExpenseUpdate } from "@repo/validator";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { expenseInput, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { createExpense, updateExpense } from "./expensesService";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);

async function setup() {
  const [a, b] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  const body = (o: Record<string, unknown> = {}) => ({
    groupId: g.id, description: "Dinner", currencyCode: "USD", amountMinor: "1000", date: "2026-12-01",
    payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] }, ...o,
  });
  const create = (o: Record<string, unknown> = {}) => createExpense(pool(), a.id, expenseInput(body(o)));
  const update = (id: string, o: Record<string, unknown>) => updateExpense(pool(), a.id, id, ExpenseUpdate.parse(body(o)));
  return { a, b, g, body, create, update };
}

test("an edit based on an older version is refused; the current version saves", async () => {
  const { create, update } = await setup();
  const v1 = await create();
  const v2 = await update(v1.id, { description: "Lunch", baseUpdatedAt: v1.updatedAt });
  expect(await fail(update(v1.id, { description: "Brunch", baseUpdatedAt: v1.updatedAt }))).toBe("STALE_EDIT");
  expect((await update(v1.id, { description: "Brunch", baseUpdatedAt: v2.updatedAt })).description).toBe("Brunch");
});

test("a re-sent edit that already landed is a no-op; an old app with no version still saves", async () => {
  const { create, update } = await setup();
  const v1 = await create();
  const v2 = await update(v1.id, { description: "Lunch", baseUpdatedAt: v1.updatedAt });
  expect((await update(v1.id, { description: "Lunch", baseUpdatedAt: v1.updatedAt })).updatedAt).toBe(v2.updatedAt);
  expect((await update(v1.id, { description: "Old app" })).description).toBe("Old app");
});

test("a multi-payer expense keeps its payers on a non-money edit; new or changed multi-payer money is refused", async () => {
  const { a, b, create, update } = await setup();
  const v = await create();
  const payers = [{ userId: a.id, amountMinor: "600" }, { userId: b.id, amountMinor: "400" }];
  const split = { type: "exact", entries: [{ userId: a.id, amountMinor: "500" }, { userId: b.id, amountMinor: "500" }] };
  // As the CSV import writes it.
  await pool().query("UPDATE expenses SET split_type = 'exact', split_input = $2 WHERE id = $1", [v.id, { payers, split }]);
  const saved = await update(v.id, { description: "Renamed", payers, split });
  expect(saved.shares.map((s) => s.paidMinor).sort()).toEqual(["400", "600"]);
  const moved = [{ userId: a.id, amountMinor: "900" }, { userId: b.id, amountMinor: "100" }];
  expect(await fail(update(v.id, { payers: moved, split }))).toBe("PAYERS_SUM_MISMATCH"); // SPLIT_INVALID over HTTP
  expect(() => expenseInput({ payers, split })).toThrow(); // creates are still one payer
});

test("a create re-sent with the same id and different fields is refused, identical is returned", async () => {
  const { create, update } = await setup();
  const id = crypto.randomUUID();
  const first = await create({ id });
  expect((await create({ id })).id).toBe(first.id);
  expect(await fail(create({ id, amountMinor: "2000", payers: first.shares.slice(0, 1).map((s) => ({ userId: s.userId, amountMinor: "2000" })) }))).toBe("ID_TAKEN");
  expect(await fail(create({ id, description: "Other" }))).toBe("ID_TAKEN");
  // Someone edited it since: a late replay of the original create still counts as saved.
  await update(id, { description: "Edited" });
  expect((await create({ id })).description).toBe("Edited");
});
