import { beforeEach, expect, test } from "bun:test";
import { GET } from "@/app/api/activity/route";
import { pool } from "../../db/client";
import { authed, expenseInput, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";
import { createExpense, deleteExpense } from "../Expenses/expensesService";
import { listActivity } from "./activityService";

beforeEach(resetDb);

test("feed: only visible entries, newest first, actor + myEffect, cursor pagination", async () => {
  const [a, b] = [await makeUser({ name: "A" }), await makeUser()];
  const g = await makeGroup(a, [b]);
  const e = await createExpense(pool(), a.id, expenseInput({
    groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] },
  }));
  await deleteExpense(pool(), a.id, e.id);
  await makeGroup(await makeUser()); // invisible to b (fixture writes no activity; add one directly)
  await pool().query("INSERT INTO activities (actor_id, type, visible_to) VALUES ($1, 'group_created', ARRAY[$1]::uuid[])", [a.id]);

  const feed = await listActivity(pool(), b.id, { limit: 20 });
  expect(feed.items.map((x) => x.type)).toEqual(["expense_deleted", "expense_created"]);
  expect(feed.items[1]).toMatchObject({ actor: { id: a.id, name: "A" }, groupId: g.id, expenseId: e.id, myEffect: { currencyCode: "USD", amountMinor: "-500" } });
  expect(feed.items[0]!.myEffect).toEqual({ currencyCode: "USD", amountMinor: "500" });
  expect(feed.items[1]!.payload).toMatchObject({ description: "Dinner", amountMinor: "1000" });

  const p1 = await listActivity(pool(), a.id, { limit: 2 });
  expect(p1.items).toHaveLength(2);
  const p2 = await listActivity(pool(), a.id, { limit: 2, cursor: p1.nextCursor! });
  expect(p2.items.map((x) => x.type)).toEqual(["expense_created"]);
  expect(p2.nextCursor).toBeNull();
});

test("GET /activity → 200, bad cursor → 400, unauth → 401", async () => {
  const as = await authed(await makeUser());
  expect((await call(GET, { as })).status).toBe(200);
  expect((await call(GET, { path: "/api/activity?cursor=bad", as })).status).toBe(400);
  expect((await call(GET)).status).toBe(401);
});
