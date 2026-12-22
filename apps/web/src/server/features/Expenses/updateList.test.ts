import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { expenseInput as input, makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { listActivity } from "../Activity/activityService";
import { createExpense, listExpenses, updateExpense } from "./expensesService";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);
const q = (o: { limit?: number; cursor?: string | null; groupId?: string; friendId?: string } = {}) => ({
  limit: 20,
  ...o,
});

test("update: full replace + system comments for amount/description/date/payers/shares", async () => {
  const [a, b] = [await makeUser({ name: "Ann" }), await makeUser({ name: "Bob" })];
  const g = await makeGroup(a, [b]);
  const split = { type: "equal", userIds: [a.id, b.id] };
  const e = await createExpense(pool(), a.id, input({ groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split }));
  const u = await updateExpense(pool(), b.id, e.id, input({ groupId: g.id, description: "Lunch", amountMinor: "2000", date: "2026-12-02", payers: [{ userId: b.id, amountMinor: "2000" }], split }));
  expect(u).toMatchObject({ description: "Lunch", amountMinor: "2000", date: "2026-12-02", updatedBy: b.id, commentsCount: 5 });
  expect(u.shares).toEqual([
    { userId: a.id, paidMinor: "0", owedMinor: "1000" },
    { userId: b.id, paidMinor: "2000", owedMinor: "1000" },
  ].sort((x, y) => (x.userId < y.userId ? -1 : 1)));
  const { rows } = await pool().query("SELECT content FROM comments WHERE expense_id = $1 AND kind = 'system' ORDER BY content", [e.id]);
  expect(rows.map((r) => r.content)).toEqual([
    "Amount changed from $10.00 to $20.00",
    "Date changed from 2026-12-01 to 2026-12-02",
    'Description changed from "Dinner" to "Lunch"',
    "Paid by changed: Ann $10.00 → $0.00, Bob $0.00 → $20.00",
    "Shares changed: Ann $5.00 → $10.00, Bob $5.00 → $10.00",
  ]);
  const act = await pool().query("SELECT 1 FROM activities WHERE type = 'expense_updated' AND expense_id = $1", [e.id]);
  expect(act.rowCount).toBe(1);
});

test("update: a quiet split change is called out, and my activity shows how much it moved me", async () => {
  const [a, b, c] = [await makeUser({ name: "Ann" }), await makeUser({ name: "Bob" }), await makeUser({ name: "Cy" })];
  const g = await makeGroup(a, [b, c]);
  const pay = [{ userId: a.id, amountMinor: "900" }];
  const e = await createExpense(pool(), a.id, input({ groupId: g.id, amountMinor: "900", payers: pay, split: { type: "equal", userIds: [a.id, b.id, c.id] } }));
  // Bob quietly moves his share onto Cy. Same amount, same payer.
  await updateExpense(pool(), b.id, e.id, input({ groupId: g.id, amountMinor: "900", payers: pay,
    split: { type: "exact", entries: [{ userId: a.id, amountMinor: "300" }, { userId: b.id, amountMinor: "0" }, { userId: c.id, amountMinor: "600" }] } }));
  const { rows } = await pool().query("SELECT content FROM comments WHERE expense_id = $1 AND kind = 'system'", [e.id]);
  expect(rows.map((r) => r.content)).toEqual(["Shares changed: Bob $3.00 → $0.00, Cy $3.00 → $6.00"]);
  const cy = (await listActivity(pool(), c.id, { limit: 5 })).items.find((x) => x.type === "expense_updated");
  expect(cy?.myEffect).toEqual({ currencyCode: "USD", amountMinor: "-300" }); // Cy now owes $3.00 more
  const ann = (await listActivity(pool(), a.id, { limit: 5 })).items.find((x) => x.type === "expense_updated");
  expect(ann?.myEffect).toBeNull(); // nothing changed for Ann
});

test("update: moving into a group I'm not in → 404; stranger → 404; payments → 400", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const foreign = await makeGroup(await makeUser());
  const e = await makeExpense({ by: a, participants: [a, b] });
  const body = input({ groupId: foreign.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id] } });
  expect(await fail(updateExpense(pool(), a.id, e.id, body))).toBe("NOT_FOUND");
  expect(await fail(updateExpense(pool(), (await makeUser()).id, e.id, { ...body, groupId: null }))).toBe("NOT_FOUND");
  await pool().query("UPDATE expenses SET is_payment = true, split_type = 'payment' WHERE id = $1", [e.id]);
  expect(await fail(updateExpense(pool(), a.id, e.id, { ...body, groupId: null }))).toBe("VALIDATION_ERROR");
});

test("list: group (members only), friend (shared), all mine; includes deleted; keyset pagination", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const g = await makeGroup(a, [c]);
  const ids: string[] = [];
  for (let i = 1; i <= 5; i++)
    ids.push((await makeExpense({ by: a, participants: [a, b], date: `2026-11-0${i}` })).id);
  const ge = await makeExpense({ by: a, participants: [a, c], groupId: g.id, date: "2026-10-01" });
  await pool().query("UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [ids[0], a.id]);

  const all = await listExpenses(pool(), a.id, q());
  expect(all.items.map((e) => e.id)).toEqual([...ids].reverse().concat(ge.id));
  expect(all.items.find((e) => e.id === ids[0])!.deletedAt).not.toBeNull();

  const p1 = await listExpenses(pool(), a.id, q({ limit: 2 }));
  expect(p1.items.map((e) => e.id)).toEqual([ids[4]!, ids[3]!]);
  const p2 = await listExpenses(pool(), a.id, q({ limit: 2, cursor: p1.nextCursor }));
  expect(p2.items.map((e) => e.id)).toEqual([ids[2]!, ids[1]!]);
  const p3 = await listExpenses(pool(), a.id, q({ limit: 2, cursor: p2.nextCursor }));
  expect(p3.items.map((e) => e.id)).toEqual([ids[0]!, ge.id]);
  expect(p3.nextCursor).toBeNull();
  expect(await fail(listExpenses(pool(), a.id, q({ cursor: "garbage!" })))).toBe("VALIDATION_ERROR");

  expect((await listExpenses(pool(), a.id, q({ groupId: g.id }))).items.map((e) => e.id)).toEqual([ge.id]);
  expect(await fail(listExpenses(pool(), b.id, q({ groupId: g.id })))).toBe("NOT_FOUND");
  expect((await listExpenses(pool(), a.id, q({ friendId: b.id }))).items).toHaveLength(5);
  expect((await listExpenses(pool(), a.id, q({ friendId: c.id }))).items.map((e) => e.id)).toEqual([ge.id]); // group co-member (B-10)
  expect(await fail(listExpenses(pool(), a.id, q({ friendId: (await makeUser()).id })))).toBe("NOT_FOUND");
  expect((await listExpenses(pool(), c.id, q())).items.map((e) => e.id)).toEqual([ge.id]);
});

test("list: a deleted group's expenses leave the all and friend lists; the group's own list keeps them", async () => {
  const [a, b] = [await makeUser({ name: "A" }), await makeUser({ name: "B" })];
  const g = await makeGroup(a, [b]);
  const ge = await createExpense(pool(), a.id, input({ groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] } }));
  await makeFriends(a, b);
  await pool().query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [g.id, a.id]); // legacy: deleted while unsettled
  expect((await listExpenses(pool(), a.id, q())).items).toHaveLength(0);
  expect((await listExpenses(pool(), a.id, q({ friendId: b.id }))).items).toHaveLength(0);
  expect((await listExpenses(pool(), a.id, q({ groupId: g.id }))).items.map((e) => e.id)).toEqual([ge.id]);
});

test("list: same-day expenses and payments come newest first, across pages too", async () => {
  const [a, b] = [await makeUser({ name: "A" }), await makeUser({ name: "B" })];
  await makeFriends(a, b);
  const made: string[] = [];
  for (let i = 0; i < 5; i++)
    made.push((await createExpense(pool(), a.id, input({ description: `E${i}`, date: "2026-12-13", amountMinor: "100", payers: [{ userId: a.id, amountMinor: "100" }], split: { type: "equal", userIds: [a.id, b.id] } }))).id);
  const newestFirst = [...made].reverse();
  expect((await listExpenses(pool(), a.id, q())).items.map((e) => e.id)).toEqual(newestFirst);
  const p1 = await listExpenses(pool(), a.id, q({ limit: 2 }));
  const p2 = await listExpenses(pool(), a.id, q({ limit: 2, cursor: p1.nextCursor }));
  const p3 = await listExpenses(pool(), a.id, q({ limit: 2, cursor: p2.nextCursor }));
  expect([...p1.items, ...p2.items, ...p3.items].map((e) => e.id)).toEqual(newestFirst);
});

test("audit: editing a 50-person split with long names saves; system notes fit the 1000-char limit and keep their order", async () => {
  const a = await makeUser({ name: "A".repeat(100) });
  const others = [];
  for (let i = 0; i < 49; i++) others.push(await makeUser({ name: `${"Person".repeat(15)} ${i}`.slice(0, 100) }));
  const g = await makeGroup(a, others);
  const ids = [a.id, ...others.map((o) => o.id)];
  const e = await createExpense(pool(), a.id, input({ groupId: g.id, amountMinor: "5000", payers: [{ userId: a.id, amountMinor: "5000" }], split: { type: "equal", userIds: ids } }));
  await updateExpense(pool(), a.id, e.id, input({ groupId: g.id, description: "Renamed", amountMinor: "9900", payers: [{ userId: a.id, amountMinor: "9900" }], split: { type: "equal", userIds: ids } }));
  const { rows } = await pool().query<{ content: string }>(
    "SELECT content FROM comments WHERE expense_id = $1 AND kind = 'system' ORDER BY created_at, id", [e.id]);
  expect(rows.every((r) => r.content.length <= 1000)).toBe(true);
  expect(rows.map((r) => r.content.split(" ")[0])).toEqual(["Amount", "Description", "Paid", "Shares"]);
  expect(rows.at(-1)!.content).toContain("more");
});
