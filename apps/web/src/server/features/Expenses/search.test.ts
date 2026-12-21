import { beforeEach, expect, test } from "bun:test";
import { ExpenseListQuery } from "@repo/validator";
import { pool } from "../../db/client";
import { expenseInput as input, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { createExpense, listExpenses } from "./expensesService";

beforeEach(resetDb);

async function setup() {
  const [a, b, x] = [await makeUser({ name: "Ann" }), await makeUser({ name: "Bob" }), await makeUser({ name: "Xi" })];
  const g = await makeGroup(a, [b]);
  const split = { type: "equal", userIds: [a.id, b.id] };
  const add = (description: string, details?: string) =>
    createExpense(pool(), a.id, input({ groupId: g.id, description, details, payers: [{ userId: a.id, amountMinor: "1000" }], split }));
  await add("Pizza night");
  await add("Taxi", "pizza place to airport");
  await add("50% off groceries");
  await add("Rent");
  // A stranger's own group: never visible to Ann, even when it matches.
  const y = await makeUser({ name: "Yu" });
  const xg = await makeGroup(x, [y]);
  await createExpense(pool(), x.id, input({ groupId: xg.id, description: "Pizza secret", payers: [{ userId: x.id, amountMinor: "1000" }], split: { type: "equal", userIds: [x.id, y.id] } }));
  return { a, g };
}
const names = (p: { items: { description: string }[] }) => p.items.map((e) => e.description).sort();

test("search: matches description or details, case-insensitive, only what I can see", async () => {
  const { a, g } = await setup();
  expect(names(await listExpenses(pool(), a.id, { limit: 20, q: "PIZZA" }))).toEqual(["Pizza night", "Taxi"]);
  expect(names(await listExpenses(pool(), a.id, { limit: 20, q: "pizza", groupId: g.id }))).toEqual(["Pizza night", "Taxi"]);
  expect(names(await listExpenses(pool(), a.id, { limit: 20, q: "sushi" }))).toEqual([]);
});

test("search: % and _ are literal, not wildcards", async () => {
  const { a } = await setup();
  expect(names(await listExpenses(pool(), a.id, { limit: 20, q: "50%" }))).toEqual(["50% off groceries"]);
  expect(names(await listExpenses(pool(), a.id, { limit: 20, q: "%" }))).toEqual(["50% off groceries"]);
  expect(names(await listExpenses(pool(), a.id, { limit: 20, q: "R_nt" }))).toEqual([]);
});

test("search query: trimmed, blank means no search, max 100 chars", () => {
  expect(ExpenseListQuery.parse({ q: "  pizza " }).q).toBe("pizza");
  expect(ExpenseListQuery.parse({ q: "   " }).q).toBeUndefined();
  expect(ExpenseListQuery.safeParse({ q: "x".repeat(101) }).success).toBe(false);
});
