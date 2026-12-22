// B-40: the server never records more than is owed.
import { beforeEach, expect, test } from "bun:test";
import { PaymentInput } from "@repo/validator";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { createPayment } from "./paymentsService";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);
const pay = (groupId: string | null, from: { id: string }, to: { id: string }, amountMinor: string, o: object = {}) =>
  createPayment(pool(), from.id, PaymentInput.parse({ groupId, fromUserId: from.id, toUserId: to.id, amountMinor, currencyCode: "USD", date: "2026-12-05", ...o }));

test("group and non-group: more than owed, wrong way round, wrong currency or settled → OVERPAYMENT", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const g = await makeGroup(a, [b]);
  for (const groupId of [g.id, null]) {
    await makeExpense({ by: a, participants: [a, b], groupId });
    expect(await fail(pay(groupId, b, a, "501"))).toBe("OVERPAYMENT");
    expect(await fail(pay(groupId, a, b, "1"))).toBe("OVERPAYMENT");
    expect(await fail(pay(groupId, b, a, "1", { currencyCode: "INR" }))).toBe("OVERPAYMENT");
    await pay(groupId, b, a, "200");
    await pay(groupId, b, a, "300");
    expect(await fail(pay(groupId, b, a, "1"))).toBe("OVERPAYMENT");
  }
});

test("two payments at once can't both settle the same debt; a same-id replay after settling still succeeds", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  const both = await Promise.all([fail(pay(g.id, b, a, "500")), fail(pay(g.id, b, a, "500"))]);
  expect(both.sort()).toEqual(["OVERPAYMENT", "resolved"]);
  await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  const id = crypto.randomUUID();
  const two = await Promise.all([pay(g.id, b, a, "500", { id }), pay(g.id, b, a, "500", { id })]);
  expect(two.map((p) => p.id)).toEqual([id, id]);
});

test("simplified group: the suggested payment (no direct debt) is allowed", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b, c]);
  await pool().query("UPDATE groups SET simplify_debts = true WHERE id = $1", [g.id]);
  await makeExpense({ by: a, participants: [b], groupId: g.id }); // b owes a 10
  await makeExpense({ by: b, participants: [c], groupId: g.id }); // c owes b 10
  await pay(g.id, c, a, "1000");
});
