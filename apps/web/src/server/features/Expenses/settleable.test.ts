// B-36/B-37: a change to an expense may only move the balance of people who can still settle it.
import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { expenseInput, makeExpense, makeFriends, makeGroup, makeUser, resetDb, waitForLockWaiters } from "../../test/fixtures";
import { removeMember } from "../Groups/membersService";
import { createPayment } from "../Payments/paymentsService";
import { deleteExpense, getExpense, restoreExpense, updateExpense } from "./expensesService";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);
const paidBy = (id: string) => [{ userId: id, amountMinor: "1000" }];
const equal = (...u: { id: string }[]) => ({ type: "equal" as const, userIds: u.map((x) => x.id) });

/** a paid $10 split a+b+c (group); c pays their 333 and leaves. */
async function leftAfterSettling() {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b, c]);
  const e = await makeExpense({ by: a, participants: [a, b, c], groupId: g.id });
  const owed = (await pool().query("SELECT owed_minor FROM expense_shares WHERE expense_id = $1 AND user_id = $2", [e.id, c.id])).rows[0].owed_minor;
  await createPayment(pool(), c.id, { groupId: g.id, fromUserId: c.id, toUserId: a.id, amountMinor: BigInt(owed), currencyCode: "USD", date: "2026-12-02" });
  await removeMember(pool(), c.id, g.id, c.id);
  return { a, b, c, g, e };
}

test("delete: refused when someone who settled and left would owe again", async () => {
  const { a, e } = await leftAfterSettling();
  expect(await fail(deleteExpense(pool(), a.id, e.id))).toBe("NOT_PARTICIPANT_ELIGIBLE");
});

test("edit: refused when it changes a departed person's balance; fine when it doesn't", async () => {
  const { a, b, g, e } = await leftAfterSettling();
  const without = expenseInput({ groupId: g.id, payers: paidBy(a.id), split: equal(a, b) });
  expect(await fail(updateExpense(pool(), a.id, e.id, without))).toBe("NOT_PARTICIPANT_ELIGIBLE");
});

test("delete: non-group, refused once the pair are no longer friends; a repeat delete stays a no-op", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const e = await makeExpense({ by: a, participants: [a, b] });
  const e2 = await makeExpense({ by: b, participants: [a, b] });
  const e3 = await makeExpense({ by: a, participants: [a, b] });
  await deleteExpense(pool(), a.id, e3.id);
  await pool().query("DELETE FROM friendships");
  expect(await fail(deleteExpense(pool(), a.id, e.id))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  expect(await fail(updateExpense(pool(), a.id, e2.id, expenseInput({ payers: paidBy(a.id), split: equal(a, b) })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  await deleteExpense(pool(), a.id, e3.id); // offline replay of a delete that already landed
});

test("restore: a friend removal committing between the check and the lock wins", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const e = await makeExpense({ by: a, participants: [a, b] });
  await deleteExpense(pool(), a.id, e.id);
  const blocker = await pool().connect();
  await blocker.query("BEGIN");
  await blocker.query("SELECT pg_advisory_xact_lock(hashtext('user:' || $1::text))", [b.id]);
  const restoring = fail(restoreExpense(pool(), a.id, e.id));
  await waitForLockWaiters(1, "SELECT pg_advisory_xact_lock_shared");
  await blocker.query("DELETE FROM friendships");
  await blocker.query("COMMIT");
  blocker.release();
  expect(await restoring).toBe("NOT_PARTICIPANT_ELIGIBLE");
});

test("hunt #5: editing a non-group expense doesn't re-create a friendship two participants removed; a newcomer is befriended", async () => {
  const [a, b, c, d] = [await makeUser(), await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(a, b); await makeFriends(a, c); await makeFriends(a, d);
  const e = await makeExpense({ by: a, participants: [a, b, c] }); // a paid: b and c owe only a
  const pair = (x: { id: string }, y: { id: string }) => [x.id, y.id].sort();
  await pool().query("DELETE FROM friendships WHERE user_low = $1 AND user_high = $2", pair(b, c)); // b and c owe each other nothing
  await updateExpense(pool(), a.id, e.id, expenseInput({ description: "Typo fixed", payers: paidBy(a.id), split: equal(a, b, c, d) }));
  const has = async (x: { id: string }, y: { id: string }) =>
    (await pool().query("SELECT 1 FROM friendships WHERE user_low = $1 AND user_high = $2", pair(x, y))).rowCount === 1;
  expect(await has(b, c)).toBe(false);
  expect(await has(b, d)).toBe(true); // d is new on it
});

test("raw m-expense-detail: an expense names its author even when they aren't in the split", async () => {
  const [a, b, c] = [await makeUser({ name: "Ana" }), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b, c]);
  const e = await makeExpense({ by: a, participants: [b, c], payerId: b.id, groupId: g.id });
  const seen = await getExpense(pool(), b.id, e.id);
  expect(seen.author?.name).toBe("Ana");
  expect(seen.users.map((u) => u.id)).not.toContain(a.id); // still only the people in it
});
