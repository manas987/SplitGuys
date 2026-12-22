// Hunt #2/#3: one settleable-debt list for leave/remove, account deletion, friend page and the payment cap.
import { beforeEach, expect, test } from "bun:test";
import { PaymentInput } from "@repo/validator";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { getFriend } from "../Friends/friendsService";
import { removeMember } from "../Groups/membersService";
import { deleteAccount } from "../Me/deleteAccount";
import { createPayment } from "./paymentsService";
import { deleteExpense, restoreExpense } from "../Expenses/lifecycle";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);
const pay = (groupId: string, from: { id: string }, to: { id: string }, amountMinor: string) =>
  createPayment(pool(), from.id, PaymentInput.parse({ groupId, fromUserId: from.id, toUserId: to.id, amountMinor, currencyCode: "USD", date: "2026-12-05" }));
const simplify = (g: { id: string }) => pool().query("UPDATE groups SET simplify_debts = true WHERE id = $1", [g.id]);

// x owes a 5 and b owes x 5: x's net is zero, but x is still in two debts.
async function middle() {
  const [a, b, x] = [await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(a, x);
  await makeFriends(b, x);
  const g = await makeGroup(a, [b, x]);
  await makeExpense({ by: a, participants: [a, x], groupId: g.id });
  await makeExpense({ by: x, participants: [x, b], groupId: g.id });
  return { a, b, x, g };
}

test("simplify off: a zero-net member still in pairwise debts can't leave, be removed or delete the account", async () => {
  const { a, x, g } = await middle();
  expect(await fail(removeMember(pool(), x.id, g.id, x.id))).toBe("BALANCE_NOT_ZERO");
  expect(await fail(removeMember(pool(), a.id, g.id, x.id))).toBe("BALANCE_NOT_ZERO");
  expect(await fail(deleteAccount(pool(), x.id))).toBe("BALANCES_NOT_SETTLED");
});

test("simplify on: after the suggested payment nobody can pay the old direct debt again, and x can leave", async () => {
  const { a, b, x, g } = await middle();
  await simplify(g);
  await pay(g.id, b, a, "500");
  expect(await fail(pay(g.id, x, a, "500"))).toBe("OVERPAYMENT");
  expect(await fail(pay(g.id, b, x, "500"))).toBe("OVERPAYMENT");
  expect((await getFriend(pool(), x.id, a.id)).balances).toEqual([]);
  expect(await fail(removeMember(pool(), x.id, g.id, x.id))).toBe("resolved");
});

test("legacy stranded debt (member left at zero net): the rest settle on nets", async () => {
  const { a, b, x, g } = await middle();
  await pool().query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [g.id, x.id]);
  expect(await fail(pay(g.id, b, a, "500"))).toBe("resolved");
  expect((await getFriend(pool(), a.id, x.id)).balances).toEqual([]);
});

test("restoring a deleted payment can't pay a debt that was settled meanwhile", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  const first = await pay(g.id, b, a, "500");
  await deleteExpense(pool(), b.id, first.id);
  await pay(g.id, b, a, "500");
  expect(await fail(restoreExpense(pool(), b.id, first.id))).toBe("OVERPAYMENT");
});

test("hunt #92: the friend page says whether we are friends", async () => {
  const { a, b, x } = await middle();
  expect((await getFriend(pool(), a.id, x.id)).isFriend).toBe(true);
  expect((await getFriend(pool(), a.id, b.id)).isFriend).toBe(false); // co-member only
});
