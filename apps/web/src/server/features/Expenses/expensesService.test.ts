import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { expenseInput, makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { groupDetail } from "../Groups/groupsService";
import { createExpense, deleteExpense, getExpense, restoreExpense, updateExpense } from "./expensesService";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code ?? (e as Error).message);

const input = expenseInput;

async function trio() {
  const [a, b, c] = [await makeUser({ name: "A" }), await makeUser({ name: "B" }), await makeUser({ name: "C" })];
  const g = await makeGroup(a, [b, c]);
  return { a, b, c, g };
}
const owed = (e: { shares: { userId: string; paidMinor: string; owedMinor: string }[] }) =>
  Object.fromEntries(e.shares.map((s) => [s.userId, [s.paidMinor, s.owedMinor]]));

test("create equal group expense: shares, users, myNet, activity with netByUser", async () => {
  const { a, b, c, g } = await trio();
  const e = await createExpense(pool(), a.id, input({
    groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id, c.id] },
  }));
  expect(e).toMatchObject({ groupId: g.id, description: "Dinner", amountMinor: "1000", isPayment: false, splitType: "equal", category: "general", date: "2026-12-01", receipt: null, commentsCount: 0, deletedAt: null, createdBy: a.id });
  expect(e.shares.reduce((s, x) => s + BigInt(x.owedMinor), 0n)).toBe(1000n);
  expect(e.users.map((u) => u.name)).toEqual(["A", "B", "C"]);
  expect(BigInt(e.myNetMinor)).toBe(1000n - BigInt(owed(e)[a.id]![1]!));
  expect(e.splitInput).toEqual({ payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id, c.id] } });
  const { rows } = await pool().query("SELECT type, payload, visible_to FROM activities WHERE expense_id = $1", [e.id]);
  expect(rows[0].type).toBe("expense_created");
  expect(rows[0].payload.netByUser[a.id]).toBe(String(e.myNetMinor));
  expect(rows[0].visible_to.sort()).toEqual([a.id, b.id, c.id].sort());
});

test("exact / percent / shares / adjustment", async () => {
  const { a, b, c, g } = await trio();
  const base = { groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }] };
  const ex = await createExpense(pool(), a.id, input({ ...base, split: { type: "exact", entries: [{ userId: b.id, amountMinor: "700" }, { userId: c.id, amountMinor: "300" }] } }));
  expect(owed(ex)[b.id]).toEqual(["0", "700"]);
  expect(owed(ex)[a.id]).toEqual(["1000", "0"]);
  const pc = await createExpense(pool(), a.id, input({ ...base, split: { type: "percent", entries: [{ userId: a.id, basisPoints: 5000 }, { userId: b.id, basisPoints: 5000 }] } }));
  expect(owed(pc)[b.id]).toEqual(["0", "500"]);
  const sh = await createExpense(pool(), a.id, input({ ...base, split: { type: "shares", entries: [{ userId: a.id, shares: 3 }, { userId: c.id, shares: 1 }] } }));
  expect(owed(sh)[c.id]).toEqual(["0", "250"]);
  const adj = await createExpense(pool(), a.id, input({ ...base, split: { type: "adjustment", entries: [{ userId: a.id, adjustmentMinor: "100" }, { userId: b.id, adjustmentMinor: "0" }, { userId: c.id, adjustmentMinor: "0" }] } }));
  expect(owed(adj)[a.id]).toEqual(["1000", "400"]);
});

test("SplitError → 422 SPLIT_INVALID with reason", async () => {
  const { a, b, g } = await trio();
  const e = await createExpense(pool(), a.id, input({ groupId: g.id, payers: [{ userId: a.id, amountMinor: "900" }], split: { type: "equal", userIds: [a.id, b.id] } })).catch((x) => x);
  expect(e.code).toBe("PAYERS_SUM_MISMATCH");
});

test("group eligibility: non-member actor → 404, non-member participant → 422", async () => {
  const { a, b, g } = await trio();
  const out = await makeUser();
  const split = { type: "equal", userIds: [a.id, b.id] };
  expect(await fail(createExpense(pool(), out.id, input({ groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split })))).toBe("NOT_FOUND");
  expect(await fail(createExpense(pool(), a.id, input({ groupId: g.id, payers: [{ userId: out.id, amountMinor: "1000" }], split })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
});

test("non-group eligibility: actor must take part; others must be friends; friendships created among participants", async () => {
  const [me, f1, f2, stranger] = [await makeUser(), await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(me, f1);
  await makeFriends(me, f2);
  const pay = (u: { id: string }) => [{ userId: u.id, amountMinor: "1000" }];
  expect(await fail(createExpense(pool(), me.id, input({ payers: pay(f1), split: { type: "equal", userIds: [f1.id, f2.id] } })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  expect(await fail(createExpense(pool(), me.id, input({ payers: pay(me), split: { type: "equal", userIds: [me.id, stranger.id] } })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  expect(await fail(createExpense(pool(), me.id, input({ payers: pay(me), split: { type: "equal", userIds: [me.id] } })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  await createExpense(pool(), me.id, input({ payers: pay(me), split: { type: "equal", userIds: [me.id, f1.id, f2.id] } }));
  const { rowCount } = await pool().query("SELECT 1 FROM friendships WHERE user_low = $1 AND user_high = $2", [f1.id, f2.id].sort());
  expect(rowCount).toBe(1);
});

test("get: visible to participants and group members; stranger → 404", async () => {
  const { a, b, c, g } = await trio();
  const e = await createExpense(pool(), a.id, input({ groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] } }));
  expect((await getExpense(pool(), c.id, e.id)).id).toBe(e.id); // member without a share
  expect(await fail(getExpense(pool(), (await makeUser()).id, e.id))).toBe("NOT_FOUND");
});

test("delete excludes from balances; restore brings it back; stranger → 404", async () => {
  const { a, b, g } = await trio();
  const e = await createExpense(pool(), a.id, input({ groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] } }));
  expect(await fail(deleteExpense(pool(), (await makeUser()).id, e.id))).toBe("NOT_FOUND");
  await deleteExpense(pool(), b.id, e.id);
  expect((await getExpense(pool(), a.id, e.id)).deletedBy).toBe(b.id);
  expect((await groupDetail(pool(), g.id, a.id)).myBalances).toEqual([]);
  const r = await restoreExpense(pool(), a.id, e.id);
  expect(r.deletedAt).toBeNull();
  expect((await groupDetail(pool(), g.id, a.id)).myBalances).toEqual([{ currencyCode: "USD", amountMinor: "500" }]);
  const { rows } = await pool().query("SELECT type FROM activities WHERE expense_id = $1 ORDER BY created_at, type", [e.id]);
  expect(rows.map((r) => r.type).sort()).toEqual(["expense_created", "expense_deleted", "expense_restored"]);
});

test("same client id sent concurrently → every send returns the one expense (B-21)", async () => {
  const { a, b, g } = await trio();
  const i = input({ id: crypto.randomUUID(), groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] } });
  const got = await Promise.all(Array.from({ length: 6 }, () => createExpense(pool(), a.id, i)));
  expect(new Set(got.map((e) => e.id))).toEqual(new Set([i.id!]));
  const { rowCount } = await pool().query("SELECT 1 FROM expenses WHERE id = $1", [i.id]);
  expect(rowCount).toBe(1);
});

test("concurrent edits: each history note starts from the value the other one left (B-22)", async () => {
  const { a, b, g } = await trio();
  const at = (amountMinor: string) =>
    input({ groupId: g.id, amountMinor, payers: [{ userId: a.id, amountMinor }], split: { type: "equal", userIds: [a.id, b.id] } });
  const e = await createExpense(pool(), a.id, at("1000"));
  await Promise.all([updateExpense(pool(), a.id, e.id, at("2000")), updateExpense(pool(), b.id, e.id, at("3000"))]);
  const { rows } = await pool().query<{ content: string }>(
    "SELECT content FROM comments WHERE expense_id = $1 AND content LIKE 'Amount%' ORDER BY created_at", [e.id]);
  // Order-free: created_at is each tx's start time, and the edit that waited on the lock may have started first.
  const froms = rows.map((r) => r.content.match(/from (\S+)/)![1]).sort();
  expect(froms).toHaveLength(2);
  expect(froms[0]).toBe("$10.00"); // exactly one note starts from the original…
  expect(["$20.00", "$30.00"]).toContain(froms[1]!); // …the other from what the first edit left
});

test("audit: restoring a live expense is a no-op even if a participant has since left the group", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  const e = await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  await pool().query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [g.id, b.id]);
  const { restoreExpense } = await import("./lifecycle");
  expect((await restoreExpense(pool(), a.id, e.id)).deletedAt).toBeNull();
});

test("non-group: a zero entry doesn't count as taking part (hunt #4)", async () => {
  const [me, f1, f2] = [await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(me, f1);
  await makeFriends(me, f2);
  const exact = (entries: [string, string][]) => ({ type: "exact" as const, entries: entries.map(([userId, amountMinor]) => ({ userId, amountMinor })) });
  // me listed with 0, f1 pays for f2: an expense I'm not in.
  expect(await fail(createExpense(pool(), me.id, input({ payers: [{ userId: f1.id, amountMinor: "1000" }], split: exact([[me.id, "0"], [f2.id, "1000"]]) })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  // only me really in it.
  expect(await fail(createExpense(pool(), me.id, input({ payers: [{ userId: me.id, amountMinor: "1000" }], split: exact([[me.id, "1000"], [f1.id, "0"]]) })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
});
