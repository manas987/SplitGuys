// B-11/B-12/B-33: a balance check (remove friend, delete group, remove member) racing an expense write
// must wait for it and then see it. Writes hold a shared per-user advisory lock; checks take it exclusively.
import { expect, test } from "bun:test";
import type { PoolClient } from "pg";
import { pool } from "../../db/client";
import { makeExpense, makeFriends, makeGroup, makeUser, waitForLockWaiters } from "../../test/fixtures";
import { api, expenseBody, world } from "../authzKit";

/** Holds back writes to `expenses` (reads pass) until the returned client commits. */
async function blockExpenseWrites(): Promise<PoolClient> {
  const blocker = await pool().connect();
  await blocker.query("BEGIN; LOCK TABLE expenses IN SHARE MODE");
  return blocker;
}

async function race(write: () => Promise<Response>, writeSql: string, check: () => Promise<Response>) {
  const blocker = await blockExpenseWrites();
  try {
    const w = write();
    await waitForLockWaiters(1, writeSql);
    // The check either waits on the writer's lock or, with a try-lock (member removal, hunt #59), refuses at once.
    let done = false;
    const c = check().finally(() => (done = true));
    await Promise.race([c, waitForLockWaiters(2)]).catch((e) => { if (!done) throw e; });
    await blocker.query("COMMIT");
    return { write: (await w).status, check: (await c).status };
  } finally {
    await blocker.query("ROLLBACK").catch(() => {}); // never leave the table locked for the next tests
    blocker.release();
  }
}

test("remove friend racing a new expense between us → the expense lands, removal 409", async () => {
  const w = await world();
  const f = await makeUser();
  await makeFriends(w.a, f);
  const r = await race(
    () => api("POST", "expenses", { auth: w.A, body: expenseBody(null, w.a.id, [w.a.id, f.id]) }),
    "INSERT INTO expenses",
    () => api("DELETE", "friends/[userId]", { auth: w.A, params: { userId: f.id } }),
  );
  expect(r).toEqual({ write: 201, check: 409 });
}, 30000);

test("delete group racing a new group expense → the expense lands, delete 409", async () => {
  const w = await world();
  const g = await makeGroup(w.a, [w.c]);
  const r = await race(
    () => api("POST", "expenses", { auth: w.A, body: expenseBody(g.id, w.a.id, [w.a.id, w.c.id]) }),
    "INSERT INTO expenses",
    () => api("DELETE", "groups/[id]", { auth: w.A, params: { id: g.id } }),
  );
  expect(r).toEqual({ write: 201, check: 409 });
}, 30000);

test("remove member racing the delete of the payment that settled them → removal 409", async () => {
  const w = await world();
  const g = await makeGroup(w.a, [w.c]);
  await makeExpense({ by: w.a, participants: [w.a, w.c], amountMinor: 1000n, groupId: g.id });
  const pay = await api("POST", "payments", {
    auth: w.C,
    body: { groupId: g.id, fromUserId: w.c.id, toUserId: w.a.id, amountMinor: "500", currencyCode: "USD", date: "2026-12-02" },
  });
  const { id } = (await pay.json()) as { id: string };
  const r = await race(
    () => api("DELETE", "expenses/[id]", { auth: w.A, params: { id } }),
    "UPDATE expenses SET deleted_at",
    () => api("DELETE", "groups/[id]/members/[userId]", { auth: w.A, params: { id: g.id, userId: w.c.id } }),
  );
  expect(r).toEqual({ write: 204, check: 409 });
}, 30000);

test("audit: remove friend racing a new non-group payment → the payment lands, removal 409", async () => {
  const w = await world();
  const f = await makeUser();
  await makeFriends(w.a, f);
  await makeExpense({ by: f, participants: [w.a, f], amountMinor: 2000n }); // a owes f 10.00, so 5.00 stays owed
  const r = await race(
    () => api("POST", "payments", { auth: w.A, body: { groupId: null, fromUserId: w.a.id, toUserId: f.id, amountMinor: "500", currencyCode: "USD", date: "2026-12-02" } }),
    "INSERT INTO expenses",
    () => api("DELETE", "friends/[userId]", { auth: w.A, params: { userId: f.id } }),
  );
  expect(r).toEqual({ write: 201, check: 409 });
}, 30000);

test("audit: a write that waited behind a group delete sees the group gone → 404, not an expense in a deleted group", async () => {
  const w = await world();
  const g = await makeGroup(w.a, [w.c]);
  // Plays deleteGroup: exclusive locks on every member, then the delete, committed while the payment waits.
  const holder = await pool().connect();
  try {
    await holder.query("BEGIN");
    for (const id of [w.a.id, w.c.id].sort()) await holder.query("SELECT pg_advisory_xact_lock(hashtext('user:' || $1::text))", [id]);
    const pay = api("POST", "payments", { auth: w.A, body: { groupId: g.id, fromUserId: w.a.id, toUserId: w.c.id, amountMinor: "500", currencyCode: "USD", date: "2026-12-02" } });
    await waitForLockWaiters(1, "SELECT pg_advisory_xact_lock_shared");
    await holder.query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [g.id, w.a.id]);
    await holder.query("COMMIT");
    expect((await pay).status).toBe(404);
  } finally {
    await holder.query("ROLLBACK").catch(() => {});
    holder.release();
  }
}, 30000);
