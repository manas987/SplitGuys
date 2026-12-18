import { beforeEach, expect, test } from "bun:test";
import { GET } from "@/app/api/me/spending/route";
import { pool } from "../../db/client";
import { authed, makeExpense, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";
import { listSpending } from "./spending";

beforeEach(resetDb);

test("my share of live, non-payment expenses (group and non-group), never someone else's", async () => {
  const [me, bob] = [await makeUser(), await makeUser()];
  const g = await makeGroup(me, [bob], { name: "Trip" });
  await makeExpense({ by: me, participants: [me, bob], amountMinor: 1000n, groupId: g.id, description: "Dinner", date: "2026-11-02" });
  await makeExpense({ by: bob, participants: [me, bob], amountMinor: 300n, currencyCode: "INR", description: "Chai", date: "2026-12-01" });
  await makeExpense({ by: bob, participants: [bob], amountMinor: 999n, description: "Bob only" });
  const gone = await makeExpense({ by: me, participants: [me], amountMinor: 50n, description: "Deleted" });
  await pool().query("UPDATE expenses SET deleted_at = now(), deleted_by = created_by WHERE id = $1", [gone.id]);
  const { rows } = await listSpending(pool(), me.id, { limit: 500 });
  expect(rows.map((r) => [r.date, r.description, r.groupName, r.currencyCode, r.minor])).toEqual([
    ["2026-11-02", "Dinner", "Trip", "USD", "500"],
    ["2026-12-01", "Chai", null, "INR", "150"],
  ]);
});

test("GET /me/spending → 401 signed out, 200 signed in", async () => {
  const me = await makeUser();
  expect((await call(GET)).status).toBe(401);
  expect(await (await call(GET, { as: await authed(me) })).json()).toEqual({ rows: [], nextCursor: null });
});

test("paged (T-08): oldest first, `limit` rows per page, nextCursor until the last page; ties on a date never skip a row", async () => {
  const me = await makeUser();
  for (const d of ["2026-01-01", "2026-01-01", "2026-01-01", "2026-02-01", "2026-03-01"])
    await makeExpense({ by: me, participants: [me], amountMinor: 100n, date: d });
  const seen: string[] = [];
  let cursor: string | undefined;
  let pages = 0;
  do {
    const p = await listSpending(pool(), me.id, { limit: 2, cursor });
    expect(p.rows.length).toBeLessThanOrEqual(2);
    seen.push(...p.rows.map((r) => r.id));
    cursor = p.nextCursor ?? undefined;
    pages++;
  } while (cursor);
  expect(pages).toBe(3);
  expect(new Set(seen).size).toBe(5);
  const as = await authed(me);
  const first = await (await call(GET, { as, path: "/api/me/spending?limit=2" })).json();
  expect(first.rows).toHaveLength(2);
  expect((await call(GET, { as, path: "/api/me/spending?limit=5000" })).status).toBe(400);
});
