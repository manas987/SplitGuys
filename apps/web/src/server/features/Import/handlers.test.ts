import { beforeEach, expect, test } from "bun:test";
import { POST as importRoute } from "@/app/api/import/splitwise/route";
import { POST as previewRoute } from "@/app/api/import/splitwise/preview/route";
import { pool } from "../../db/client";
import { authed, makeFriends, makeUser, resetDb, resetRateLimits } from "../../test/fixtures";
import { call, errCode } from "../../test/http";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

// Same shape as a real Splitwise export (made-up people). Totals: Asha −60, Ben +240, Chen −180 INR.
const CSV = `Date,Description,Category,Cost,Currency,Asha Rao,Ben Ali,Chen Wu

2026-09-12,Groceries run,Groceries,300.00,INR,-100.00,200.00,-100.00
2026-09-13,"Milk, bread and eggs",Groceries,90.00,INR,60.00,-30.00,-30.00
2026-09-14,Ben paid Asha,Payment,50.00,INR,-50.00,50.00,0.00
2026-09-15,Two payers,Dining out,100.00,INR,30.00,20.00,-50.00
2026-09-16,Nothing owed,General,10.00,INR,0.00,0.00,0.00

2026-12-13,Total balance, , ,INR,-60.00,240.00,-180.00
`;

async function setup() {
  const me = await makeUser({ name: "Asha Rao" });
  const ben = await makeUser({ name: "Ben Ali" });
  await makeFriends(me, ben);
  return { me, ben, as: await authed(me) };
}

test("preview: people with suggested matches (me by name, friends by name), counts and Splitwise's totals", async () => {
  const { ben, as } = await setup();
  const r = await call(previewRoute, { body: { csv: CSV }, as });
  expect(r.status).toBe(200);
  const p = await r.json();
  expect(p.people).toEqual([
    { name: "Asha Rao", suggestion: { kind: "me" } },
    { name: "Ben Ali", suggestion: { kind: "user", userId: ben.id } },
    { name: "Chen Wu", suggestion: null },
  ]);
  expect(p).toMatchObject({ expenses: 3, payments: 1, skipped: [{ line: 7, reason: "Nobody owes anything" }], totalsMatch: true, alreadyImported: null });
  expect(p.totals).toEqual([{ currencyCode: "INR", amounts: ["-6000", "24000", "-18000"] }]);
  expect(p.dates).toEqual({ from: "2026-09-12", to: "2026-09-15" });
});

test("import: new group with everyone, invites unknown people by email, balances match Splitwise exactly", async () => {
  const { me, ben, as } = await setup();
  const people = [{ kind: "me" }, { kind: "user", userId: ben.id }, { kind: "email", email: "chen@example.com", name: "Chen Wu" }];
  const r = await call(importRoute, { body: { csv: CSV, groupName: "Dharma Valley", people }, as });
  expect(r.status).toBe(201);
  const out = await r.json();
  expect(out).toMatchObject({ expenses: 3, payments: 1, skipped: 1 });

  const db = pool();
  const g = (await db.query("SELECT name, default_currency FROM groups WHERE id = $1", [out.groupId])).rows[0];
  expect(g).toEqual({ name: "Dharma Valley", default_currency: "INR" });
  const chen = (await db.query("SELECT id, status FROM users WHERE email = 'chen@example.com'")).rows[0];
  expect(chen.status).toBe("invited");
  const nets = (await db.query(
    `SELECT s.user_id, sum(s.paid_minor - s.owed_minor)::text AS net FROM expense_shares s JOIN expenses e ON e.id = s.expense_id
     WHERE e.group_id = $1 GROUP BY s.user_id`, [out.groupId])).rows;
  expect(Object.fromEntries(nets.map((n) => [n.user_id, n.net]))).toEqual({ [me.id]: "-6000", [ben.id]: "24000", [chen.id]: "-18000" });
  const pay = (await db.query("SELECT count(*)::int n FROM expenses WHERE group_id = $1 AND is_payment", [out.groupId])).rows[0];
  expect(pay.n).toBe(1);
});

test("import logs one activity line that says it was imported, with counts (B-34)", async () => {
  const { ben, as } = await setup();
  const people = [{ kind: "me" }, { kind: "user", userId: ben.id }, { kind: "email", email: "chen@example.com", name: "Chen Wu" }];
  const out = await (await call(importRoute, { body: { csv: CSV, groupName: "Dharma Valley", people }, as })).json();
  const rows = (await pool().query("SELECT type, payload FROM activities WHERE group_id = $1", [out.groupId])).rows;
  expect(rows).toEqual([{ type: "group_created", payload: { name: "Dharma Valley", imported: { expenses: 3, payments: 1 } } }]);
});

test("the same file can't be imported twice (409 ALREADY_IMPORTED); preview points at the existing group", async () => {
  const { ben, as } = await setup();
  const body = { csv: CSV, groupName: "Trip", people: [{ kind: "me" }, { kind: "user", userId: ben.id }, { kind: "email", email: "c@example.com", name: "Chen" }] };
  const first = await (await call(importRoute, { body, as })).json();
  const again = await call(importRoute, { body, as });
  expect(again.status).toBe(409);
  expect(await errCode(again)).toBe("ALREADY_IMPORTED");
  expect((await (await call(previewRoute, { body: { csv: CSV }, as })).json()).alreadyImported).toBe(first.groupId);
});

test("two imports of the same file at once (double submit) make one group, not two", async () => {
  const { me, ben, as } = await setup();
  const body = { csv: CSV, groupName: "Trip", people: [{ kind: "me" }, { kind: "user", userId: ben.id }, { kind: "email", email: "c@example.com", name: "Chen" }] };
  const rs = await Promise.all([call(importRoute, { body, as }), call(importRoute, { body, as })]);
  expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
  const { rows } = await pool().query("SELECT count(*)::int AS n FROM groups WHERE created_by = $1", [me.id]);
  expect(rows[0].n).toBe(1);
});

test("mapping errors: wrong count, nobody is me, the same person twice, a non-friend user id", async () => {
  const { me, ben, as } = await setup();
  const stranger = await makeUser();
  const chen = { kind: "email", email: "c@example.com", name: "Chen" };
  const bad = async (people: unknown[]) => call(importRoute, { body: { csv: CSV, groupName: "T", people }, as });
  expect((await bad([{ kind: "me" }, chen])).status).toBe(400);
  expect((await bad([{ kind: "user", userId: ben.id }, chen, { kind: "email", email: "d@example.com", name: "D" }])).status).toBe(400);
  expect((await bad([{ kind: "me" }, { kind: "user", userId: me.id }, chen])).status).toBe(400);
  expect(await errCode(await bad([{ kind: "me" }, { kind: "user", userId: stranger.id }, chen]))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  expect(Number((await pool().query("SELECT count(*) FROM groups")).rows[0].count)).toBe(0); // nothing half-imported
});

test("not a Splitwise file → 400 with a readable message; unauthenticated → 401", async () => {
  const { as } = await setup();
  const r = await call(previewRoute, { body: { csv: "name,email\nA,a@b.c\n" }, as });
  expect(r.status).toBe(400);
  expect((await r.json()).error.message).toMatch(/Splitwise/);
  expect((await call(previewRoute, { body: { csv: CSV } })).status).toBe(401);
});

test("hunt #71: the same export downloaded again (only the totals row's date changes) is still 'already imported'", async () => {
  const { ben, as } = await setup();
  const people = [{ kind: "me" }, { kind: "user", userId: ben.id }, { kind: "email", email: "c@example.com", name: "Chen" }];
  const first = await (await call(importRoute, { body: { csv: CSV, groupName: "Trip", people }, as })).json();
  const later = CSV.replace("2026-12-13,Total balance", "2026-12-20,Total balance");
  expect(later).not.toBe(CSV);
  expect(await errCode(await call(importRoute, { body: { csv: later, groupName: "Trip", people }, as }))).toBe("ALREADY_IMPORTED");
  expect((await (await call(previewRoute, { body: { csv: later }, as })).json()).alreadyImported).toBe(first.groupId);
});
