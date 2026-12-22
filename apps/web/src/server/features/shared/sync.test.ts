// Offline-first server side: retry-safe creates (client ids) and live-sync pings.
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { PaymentInput } from "@repo/validator";
import { GET } from "@/app/api/realtime/token/route";
import { pool } from "../../db/client";
import type { HttpError } from "../../http/errors";
import { bg } from "../../mail/mail";
import { realtimeIO } from "../../realtime/ably";
import { authed, expenseInput, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { call } from "../../test/http";
import { createComment } from "../Comments/commentsService";
import { createExpense } from "../Expenses/expensesService";
import { createPayment } from "../Payments/paymentsService";

const saved = { key: process.env.ABLY_API_KEY, fetch: realtimeIO.fetch, after: bg.after };
let tasks: Promise<unknown>[] = [];
let pinged: string[][] = [];
beforeAll(() => {
  bg.after = (t) => void tasks.push(Promise.resolve().then(t));
  realtimeIO.fetch = (async (_u: string, i: RequestInit) => {
    pinged.push(JSON.parse(i.body as string).channels);
    return new Response("{}");
  }) as typeof fetch;
});
afterAll(() => {
  bg.after = saved.after;
  realtimeIO.fetch = saved.fetch;
  saved.key === undefined ? delete process.env.ABLY_API_KEY : (process.env.ABLY_API_KEY = saved.key);
});
beforeEach(async () => {
  await resetDb();
  process.env.ABLY_API_KEY = "app.key:secret";
  tasks = [];
  pinged = [];
});
const fail = (p: Promise<unknown>) => p.then(() => "resolved", (e) => (e as HttpError).code);
const count = async (table: string, id: string) =>
  Number((await pool().query(`SELECT count(*) FROM ${table} WHERE id = $1`, [id])).rows[0].count);
const activities = async (expenseId: string) =>
  Number((await pool().query("SELECT count(*) FROM activities WHERE expense_id = $1", [expenseId])).rows[0].count);

async function setup() {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  const g = await makeGroup(a, [b, c]);
  const eq = (id?: string) =>
    expenseInput({ id, groupId: g.id, payers: [{ userId: a.id, amountMinor: "1000" }], split: { type: "equal", userIds: [a.id, b.id] } });
  return { a, b, c, g, eq };
}

test("expense: same client id twice → one row, same response, one activity; someone else's id → 409", async () => {
  const { a, b, eq } = await setup();
  const id = crypto.randomUUID();
  const first = await createExpense(pool(), a.id, eq(id));
  expect(first.id).toBe(id);
  expect(await createExpense(pool(), a.id, eq(id))).toEqual(first);
  expect(await count("expenses", id)).toBe(1);
  expect(await activities(id)).toBe(1);
  expect(await fail(createExpense(pool(), b.id, eq(id)))).toBe("ID_TAKEN");
});

test("payment and comment are retry-safe the same way", async () => {
  const { a, b, g, eq } = await setup();
  await createExpense(pool(), a.id, eq()); // b owes a 5.00
  const pid = crypto.randomUUID();
  const p = () => PaymentInput.parse({ id: pid, groupId: g.id, fromUserId: b.id, toUserId: a.id, amountMinor: "500", currencyCode: "USD", date: "2026-12-05" });
  const first = await createPayment(pool(), b.id, p());
  expect(await createPayment(pool(), b.id, p())).toEqual(first);
  expect(await count("expenses", pid)).toBe(1);
  expect(await fail(createPayment(pool(), a.id, p()))).toBe("ID_TAKEN");

  const e = await createExpense(pool(), a.id, eq());
  const cid = crypto.randomUUID();
  const c1 = await createComment(pool(), a.id, e.id, "hi", cid);
  expect(c1.id).toBe(cid);
  expect(await createComment(pool(), a.id, e.id, "hi", cid)).toEqual(c1);
  expect(await count("comments", cid)).toBe(1);
  expect(await fail(createComment(pool(), b.id, e.id, "hi", cid))).toBe("ID_TAKEN");
});

test("a group expense pings the actor and every member, once, after the response", async () => {
  const { a, b, c, eq } = await setup();
  pinged = [];
  await createExpense(pool(), a.id, eq());
  await Promise.all(tasks);
  expect(pinged).toHaveLength(1);
  expect(pinged[0]!.sort()).toEqual([a.id, b.id, c.id].map((id) => `user:${id}`).sort());
});

test("GET /api/realtime/token: 401 signed out, 503 with no key, a token when signed in", async () => {
  const a = await makeUser();
  expect((await call(GET)).status).toBe(401);
  const as = await authed(a);
  const ok = await call(GET, { as: { bearer: as.bearer } });
  expect(ok.status).toBe(200);
  expect((await ok.json()).token.split(".")).toHaveLength(3);
  delete process.env.ABLY_API_KEY;
  const off = await call(GET, { as: { cookie: as.cookie } });
  expect(off.status).toBe(503);
  expect((await off.json()).error.code).toBe("REALTIME_OFF");
});
