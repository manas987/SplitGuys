// IDOR + data-exposure cases beyond the plain stranger row of the matrix (§5 eligibility, §9 data exposure).
import { describe, expect, test } from "bun:test";
import { pool } from "../db/client";
import { api, expenseBody, world } from "./authzKit";

const status = async (p: Promise<Response>) => (await p).status;

describe("expense eligibility", () => {
  test("group expense with a non-member participant → 422", async () => {
    const w = await world();
    const r = await api("POST", "expenses", { auth: w.A, body: expenseBody(w.g.id, w.a.id, [w.a.id, w.b.id]) });
    expect(r.status).toBe(422);
  });
  test("group expense with a non-member payer → 422", async () => {
    const w = await world();
    const r = await api("POST", "expenses", { auth: w.A, body: expenseBody(w.g.id, w.f.id, [w.a.id, w.c.id]) });
    expect(r.status).toBe(422);
  });
  test("non-group expense with a non-friend participant → 422", async () => {
    const w = await world();
    const r = await api("POST", "expenses", { auth: w.B, body: expenseBody(null, w.b.id, [w.b.id, w.a.id]) });
    expect(r.status).toBe(422);
    const { rows } = await pool().query("SELECT 1 FROM expense_shares WHERE user_id = $1", [w.b.id]);
    expect(rows).toHaveLength(0);
  });
  test("non-group expense where the actor is neither payer nor participant → 422", async () => {
    const w = await world();
    const r = await api("POST", "expenses", { auth: w.A, body: expenseBody(null, w.c.id, [w.c.id, w.f.id]) });
    expect(r.status).toBe(422);
  });
  test("moving my expense into a group I'm not in → 404", async () => {
    const w = await world();
    const r = await api("PATCH", "expenses/[id]", {
      auth: w.A, params: { id: w.e.id }, body: expenseBody(w.gb.id, w.a.id, [w.a.id]),
    });
    expect(r.status).toBe(404);
  });
  test("stranger PATCH/DELETE leaves the expense untouched", async () => {
    const w = await world();
    await api("PATCH", "expenses/[id]", { auth: w.B, params: { id: w.e.id }, body: expenseBody(null, w.b.id, [w.b.id], "Pwned") });
    await api("DELETE", "expenses/[id]", { auth: w.B, params: { id: w.e.id } });
    const { rows } = await pool().query("SELECT description, deleted_at FROM expenses WHERE id = $1", [w.e.id]);
    expect(rows[0]).toEqual({ description: "Expense", deleted_at: null });
  });
});

describe("payments", () => {
  test("non-group payment between two other users → rejected", async () => {
    const w = await world();
    const s = await status(api("POST", "payments", {
      auth: w.B,
      body: { groupId: null, fromUserId: w.a.id, toUserId: w.c.id, amountMinor: "100", currencyCode: "USD", date: "2026-12-02" },
    }));
    expect([404, 422]).toContain(s);
  });
  test("group payment to a non-member → 422", async () => {
    const w = await world();
    const s = await status(api("POST", "payments", {
      auth: w.A,
      body: { groupId: w.g.id, fromUserId: w.a.id, toUserId: w.b.id, amountMinor: "100", currencyCode: "USD", date: "2026-12-02" },
    }));
    expect(s).toBe(422);
  });
});

describe("groups & friends", () => {
  test("creating a group with a non-friend member → 422", async () => {
    const w = await world();
    expect(await status(api("POST", "groups", { auth: w.B, body: { name: "x", memberIds: [w.a.id] } }))).toBe(422);
  });
  test("adding a non-friend to my group by userId → 422", async () => {
    const w = await world();
    expect(await status(api("POST", "groups/[id]/members", { auth: w.A, params: { id: w.g.id }, body: { userId: w.b.id } }))).toBe(422);
  });
  test("stranger cannot remove a member of another group", async () => {
    const w = await world();
    expect(await status(api("DELETE", "groups/[id]/members/[userId]", { auth: w.B, params: { id: w.g.id, userId: w.c.id } }))).toBe(404);
  });
});

describe("comments", () => {
  test("another member cannot delete my comment → 404", async () => {
    const w = await world();
    expect(await status(api("DELETE", "comments/[id]", { auth: w.C, params: { id: w.comment } }))).toBe(404);
  });
});

describe("data exposure", () => {
  test("stranger's list endpoints never mention the victim", async () => {
    const w = await world();
    for (const r of ["friends", "groups", "expenses", "balances", "activity"]) {
      const res = await api("GET", r, { auth: w.B });
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).not.toContain(w.a.email);
      expect(text).not.toContain(w.g.id);
    }
  });
  test("bearer auth works; bogus token → 401", async () => {
    const w = await world();
    expect(await status(api("GET", "me", { auth: w.A, via: "bearer" }))).toBe(200);
    const bad = { cookie: "sw_session=nope", bearer: "Bearer nope" };
    expect(await status(api("GET", "me", { auth: bad, via: "bearer" }))).toBe(401);
    expect(await status(api("GET", "me", { auth: bad }))).toBe(401);
  });
  test("non-uuid ids → 404, never 500", async () => {
    const w = await world();
    expect(await status(api("GET", "expenses/[id]", { auth: w.A, params: { id: "1 OR 1=1" } }))).toBe(404);
  });
});
