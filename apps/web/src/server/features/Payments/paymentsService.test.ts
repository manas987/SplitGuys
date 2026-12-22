import { beforeEach, expect, test } from "bun:test";
import { PaymentInput } from "@repo/validator";
import { POST } from "@/app/api/payments/route";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { authed, makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";
import { groupDetail } from "../Groups/groupsService";
import { createPayment } from "./paymentsService";

beforeEach(resetDb);
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);
const pay = (o: Record<string, unknown>) =>
  PaymentInput.parse({ groupId: null, amountMinor: "500", currencyCode: "USD", date: "2026-12-05", ...o });

test("group payment settles the balance to zero; payment-shaped expense", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  await makeExpense({ by: a, participants: [a, b], groupId: g.id });
  const p = await createPayment(pool(), b.id, pay({ groupId: g.id, fromUserId: b.id, toUserId: a.id }));
  expect(p).toMatchObject({ isPayment: true, splitType: "payment", splitInput: null, amountMinor: "500", myNetMinor: "500" });
  expect(p.shares).toContainEqual({ userId: a.id, paidMinor: "0", owedMinor: "500" });
  expect((await groupDetail(pool(), g.id, a.id)).myBalances).toEqual([]);
  const { rows } = await pool().query("SELECT type FROM activities WHERE expense_id = $1", [p.id]);
  expect(rows[0].type).toBe("payment_created");
});

test("group eligibility: non-member actor → 404; party not a member → 422", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b]);
  expect(await fail(createPayment(pool(), c.id, pay({ groupId: g.id, fromUserId: b.id, toUserId: a.id })))).toBe("NOT_FOUND");
  expect(await fail(createPayment(pool(), a.id, pay({ groupId: g.id, fromUserId: c.id, toUserId: a.id })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
});

test("non-group: I must be a party and the parties must be friends", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  await makeFriends(a, b);
  expect(await fail(createPayment(pool(), c.id, pay({ fromUserId: a.id, toUserId: b.id })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  expect(await fail(createPayment(pool(), a.id, pay({ fromUserId: a.id, toUserId: c.id })))).toBe("NOT_PARTICIPANT_ELIGIBLE");
  await makeExpense({ by: b, participants: [a, b] }); // a owes b
  const p = await createPayment(pool(), b.id, pay({ fromUserId: a.id, toUserId: b.id }));
  expect(p.groupId).toBeNull();
});

test("POST /payments → 201; self-payment → 400", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  await makeExpense({ by: b, participants: [a, b] });
  const as = await authed(a);
  const body = { groupId: null, fromUserId: a.id, toUserId: b.id, amountMinor: "100", currencyCode: "USD", date: "2026-12-05" };
  expect((await call(POST, { body, as })).status).toBe(201);
  expect((await call(POST, { body: { ...body, toUserId: a.id }, as })).status).toBe(400);
});

test("audit: the same client id sent twice at once records one payment, both calls succeed", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  await makeExpense({ by: b, participants: [a, b] });
  const id = crypto.randomUUID();
  const body = pay({ id, fromUserId: a.id, toUserId: b.id });
  const [x, y] = await Promise.all([createPayment(pool(), a.id, body), createPayment(pool(), a.id, body)]);
  expect([x.id, y.id]).toEqual([id, id]);
});

test("audit: a payment id that is one of my normal expenses → 409, not that expense", async () => {
  const [a, b] = [await makeUser(), await makeUser()];
  await makeFriends(a, b);
  const e = await makeExpense({ by: a, participants: [a, b] });
  expect(await fail(createPayment(pool(), a.id, pay({ id: e.id, fromUserId: a.id, toUserId: b.id })))).toBe("ID_TAKEN");
});
