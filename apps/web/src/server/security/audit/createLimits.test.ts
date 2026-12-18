// T-08: create/edit endpoints are rate-limited per user, generously (an offline phone syncing a backlog
// must never hit them). Each bucket is pre-filled to its cap, so the next call must be 429.
import { expect, test } from "bun:test";
import { pool } from "../../db/client";
import { api, expenseBody, world } from "../authzKit";

const fill = (key: string, count: number) =>
  pool().query("INSERT INTO rate_limits (key, reset_at, count) VALUES ($1, now() + interval '1 hour', $2)", [key, count]);

test("create and edit endpoints answer 429 once the user's hourly bucket is full", async () => {
  const w = await world();
  const me = w.a.id;
  const body = expenseBody(w.g.id, me, [me, w.c.id]);
  const cases: [string, string, () => Promise<Response>, number][] = [
    ["money-write", "POST expenses", () => api("POST", "expenses", { auth: w.A, body }), 600],
    ["money-write", "POST payments", () => api("POST", "payments", {
      auth: w.A, body: { groupId: w.g.id, fromUserId: me, toUserId: w.c.id, amountMinor: "1", currencyCode: "USD", date: "2026-12-02" } }), 600],
    ["expense-edit", "PATCH expense", () => api("PATCH", "expenses/[id]", { auth: w.A, params: { id: w.e.id }, body }), 600],
    ["comment", "POST comment", () => api("POST", "expenses/[id]/comments", { auth: w.A, params: { id: w.e.id }, body: { content: "hi" } }), 300],
    ["group-create", "POST group", () => api("POST", "groups", { auth: w.A, body: { name: "X", type: "other" } }), 60],
  ];
  for (const [bucket, label, call, cap] of cases) {
    await pool().query("DELETE FROM rate_limits");
    await fill(`${bucket}:${me}`, cap);
    const r = await call();
    expect({ label, status: r.status }).toEqual({ label, status: 429 });
    expect(r.headers.get("Retry-After")).toBeTruthy();
  }
}, 30000);
