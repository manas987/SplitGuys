// §5/§9 write access: a removed group member keeps read access to expenses they had a share in,
// but must not change them (delete/restore/edit/receipt/comment), and the zero-balance check on
// member removal must not be bypassable via soft-deleted groups or expenses.
import { describe, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { api, expenseBody, fileForm, PNG, world, type World } from "../authzKit";

// g = {a, c}; e = a paid $10 split a+c. Settle c's $5 then remove c → c still has a share in e.
async function removeC(w: World) {
  const pay = await api("POST", "payments", {
    auth: w.C,
    body: { groupId: w.g.id, fromUserId: w.c.id, toUserId: w.a.id, amountMinor: "500", currencyCode: "USD", date: "2026-12-02" },
  });
  expect(pay.status).toBe(201);
  const r = await api("DELETE", "groups/[id]/members/[userId]", { auth: w.A, params: { id: w.g.id, userId: w.c.id } });
  expect(r.status).toBe(204);
}
const id = (w: World) => ({ params: { id: w.e.id } });

describe("removed group member", () => {
  test("can still read the expense", async () => {
    const w = await world();
    await removeC(w);
    expect((await api("GET", "expenses/[id]", { auth: w.C, ...id(w) })).status).toBe(200);
  });
  test("cannot delete, restore, edit, upload/remove receipt or comment → 404", async () => {
    const w = await world();
    await removeC(w);
    expect((await api("DELETE", "expenses/[id]", { auth: w.C, ...id(w) })).status).toBe(404);
    const patch = await api("PATCH", "expenses/[id]", { auth: w.C, ...id(w), body: expenseBody(null, w.a.id, [w.a.id, w.c.id]) });
    expect(patch.status).toBe(404);
    expect((await api("POST", "expenses/[id]/receipt", { auth: w.C, ...id(w), form: fileForm(PNG) })).status).toBe(404);
    expect((await api("DELETE", "expenses/[id]/receipt", { auth: w.C, ...id(w) })).status).toBe(404);
    expect((await api("POST", "expenses/[id]/comments", { auth: w.C, ...id(w), body: { content: "hi" } })).status).toBe(404);
    // c settled and left: deleting would make them owed again with no way to settle it (B-36), so A can't either.
    expect((await api("DELETE", "expenses/[id]", { auth: w.A, ...id(w) })).status).toBe(422);
    expect((await api("POST", "expenses/[id]/restore", { auth: w.C, ...id(w) })).status).toBe(404);
    const { rows } = await pool().query("SELECT group_id FROM expenses WHERE id = $1", [w.e.id]);
    expect(rows[0].group_id).toBe(w.g.id);
  });
  test("non-group expense: participants keep write access", async () => {
    const w = await world();
    expect((await api("DELETE", "expenses/[id]", { auth: w.C, params: { id: w.e2.id } })).status).toBe(204);
  });
  test("expenses in a soft-deleted group are read-only → 404 on write", async () => {
    const w = await world();
    await softDeleteGroup(w); // a group deleted while unsettled (only possible before B-33)
    expect((await api("DELETE", "expenses/[id]", { auth: w.A, ...id(w) })).status).toBe(404);
  });
});

const softDeleteGroup = (w: World) =>
  pool().query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [w.g.id, w.a.id]);

describe("zero-balance check on removal", () => {
  test("removing a member from a soft-deleted group → 404 (would hide their debt)", async () => {
    const w = await world();
    expect((await api("DELETE", "groups/[id]/members/[userId]", { auth: w.A, params: { id: w.g.id, userId: w.c.id } })).status).toBe(409);
    expect((await api("DELETE", "groups/[id]", { auth: w.A, params: { id: w.g.id } })).status).toBe(409);
    await softDeleteGroup(w); // legacy: deleted while unsettled
    expect((await api("DELETE", "groups/[id]/members/[userId]", { auth: w.A, params: { id: w.g.id, userId: w.c.id } })).status).toBe(404);
  });
  test("restoring an expense whose participant left the group → 422 NOT_ELIGIBLE", async () => {
    const w = await world();
    expect((await api("DELETE", "expenses/[id]", { auth: w.A, ...id(w) })).status).toBe(204);
    expect((await api("DELETE", "groups/[id]/members/[userId]", { auth: w.A, params: { id: w.g.id, userId: w.c.id } })).status).toBe(204);
    const r = await api("POST", "expenses/[id]/restore", { auth: w.A, ...id(w) });
    expect(r.status).toBe(422);
    const { rows } = await pool().query("SELECT deleted_at FROM expenses WHERE id = $1", [w.e.id]);
    expect(rows[0].deleted_at).not.toBeNull();
  });
});

describe("soft-deleted expense (B-13)", () => {
  test("edit, comment and receipt → 404 until restored", async () => {
    const w = await world();
    expect((await api("DELETE", "expenses/[id]", { auth: w.A, ...id(w) })).status).toBe(204);
    const patch = await api("PATCH", "expenses/[id]", { auth: w.A, ...id(w), body: expenseBody(w.g.id, w.a.id, [w.a.id, w.c.id]) });
    expect(patch.status).toBe(404);
    expect((await api("POST", "expenses/[id]/comments", { auth: w.A, ...id(w), body: { content: "hi" } })).status).toBe(404);
    expect((await api("POST", "expenses/[id]/receipt", { auth: w.A, ...id(w), form: fileForm(PNG) })).status).toBe(404);
    expect((await api("POST", "expenses/[id]/restore", { auth: w.A, ...id(w) })).status).toBe(200);
    expect((await api("POST", "expenses/[id]/comments", { auth: w.A, ...id(w), body: { content: "hi" } })).status).toBe(201);
  });
});

describe("upper-case ids (C1)", () => {
  test("upper-case userId cannot remove a member who owes, nor a friend with a balance", async () => {
    const w = await world();
    const userId = w.c.id.toUpperCase();
    const r = await api("DELETE", "groups/[id]/members/[userId]", { auth: w.A, params: { id: w.g.id.toUpperCase(), userId } });
    expect(r.status).toBe(409);
    const f = await api("DELETE", "friends/[userId]", { auth: w.A, params: { userId } });
    expect(f.status).toBe(409);
  });
});
