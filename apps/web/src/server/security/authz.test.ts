// §9 authz matrix: every §5 auth endpoint × {anonymous 401, stranger 404, member 2xx, CSRF 403}.
// IDOR extras: authz.idor.test.ts; auth flows: authz.auth.test.ts; uploads: authz.upload.test.ts.
import { describe, expect, test } from "bun:test";
import { pool } from "../db/client";
import {
  EVIL,
  type World,
  SECRET,
  api,
  expenseBody,
  fileForm,
  PNG,
  receipt,
  world,
} from "./authzKit";

type P = Record<string, string>;
type Row = {
  m: string;
  r: string;
  ok: number;
  /** stranger B (no relation to the resource) must get 404 */
  stranger?: boolean;
  pre?: (w: World) => Promise<P | void>;
  params?: (w: World, x: P) => P;
  query?: [string, (w: World) => string];
  body?: (w: World) => unknown;
  /** body B sends in the stranger case (defaults to body) */
  sBody?: (w: World) => unknown;
  form?: () => FormData;
};

const softDeleteGroup = async (w: World) => {
  await pool().query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [w.g.id, w.a.id]);
};
const softDeleteExpense = async (w: World) => {
  await pool().query("UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [w.e.id, w.a.id]);
};
/** Only settled groups can be deleted: drop the group's expenses from the ledger. */
const settleGroup = async (w: World) => {
  await pool().query("UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE group_id = $1", [w.g.id, w.a.id]);
};
const g = (w: World) => ({ id: w.g.id });
const e = (w: World) => ({ id: w.e.id });

const ROWS: Row[] = [
  { m: "GET", r: "me", ok: 200 },
  { m: "PATCH", r: "me", ok: 200, body: () => ({ name: "Renamed" }) },
  { m: "GET", r: "friends", ok: 200 },
  { m: "POST", r: "friends", ok: 201, body: () => ({ email: "new.person@example.com", name: "New" }) },
  { m: "GET", r: "friends/[userId]", ok: 200, stranger: true, params: (w) => ({ userId: w.c.id }) },
  { m: "DELETE", r: "friends/[userId]", ok: 204, stranger: true, params: (w) => ({ userId: w.f.id }) },
  { m: "GET", r: "groups", ok: 200 },
  { m: "POST", r: "groups", ok: 201, body: (w) => ({ name: "Trip", memberIds: [w.c.id] }) },
  { m: "GET", r: "groups/[id]", ok: 200, stranger: true, params: g },
  { m: "PATCH", r: "groups/[id]", ok: 200, stranger: true, params: g, body: () => ({ name: "Hacked" }) },
  { m: "DELETE", r: "groups/[id]", ok: 204, stranger: true, params: g, pre: settleGroup },
  { m: "POST", r: "groups/[id]/restore", ok: 200, stranger: true, params: g, pre: softDeleteGroup },
  {
    m: "POST", r: "groups/[id]/members", ok: 201, stranger: true, params: g,
    body: (w) => ({ userId: w.f.id }), sBody: (w) => ({ userId: w.d.id }),
  },
  {
    m: "DELETE", r: "groups/[id]/members/[userId]", ok: 204, stranger: true,
    pre: async (w) => {
      await pool().query("INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)", [w.g.id, w.f.id]);
    },
    params: (w) => ({ id: w.g.id, userId: w.f.id }),
  },
  { m: "GET", r: "expenses", ok: 200 },
  { m: "GET", r: "expenses", ok: 200, stranger: true, query: ["groupId", (w) => w.g.id] },
  { m: "GET", r: "expenses", ok: 200, stranger: true, query: ["friendId", (w) => w.c.id] },
  {
    m: "POST", r: "expenses", ok: 201, stranger: true,
    body: (w) => expenseBody(w.g.id, w.a.id, [w.a.id, w.c.id]),
    sBody: (w) => expenseBody(w.g.id, w.b.id, [w.b.id]),
  },
  { m: "GET", r: "expenses/[id]", ok: 200, stranger: true, params: e },
  { m: "GET", r: "expenses/[id]", ok: 200, stranger: true, params: (w) => ({ id: w.e2.id }) },
  {
    m: "PATCH", r: "expenses/[id]", ok: 200, stranger: true, params: e,
    body: (w) => expenseBody(w.g.id, w.a.id, [w.a.id, w.c.id], "Edited"),
    sBody: (w) => expenseBody(null, w.b.id, [w.b.id, w.d.id], "Stolen"),
  },
  { m: "DELETE", r: "expenses/[id]", ok: 204, stranger: true, params: e },
  { m: "POST", r: "expenses/[id]/restore", ok: 200, stranger: true, params: e, pre: softDeleteExpense },
  {
    m: "POST", r: "payments", ok: 201, stranger: true,
    body: (w) => ({ groupId: w.g.id, fromUserId: w.c.id, toUserId: w.a.id, amountMinor: "500", currencyCode: "USD", date: "2026-12-02" }),
    sBody: (w) => ({ groupId: w.g.id, fromUserId: w.b.id, toUserId: w.a.id, amountMinor: "500", currencyCode: "USD", date: "2026-12-02" }),
  },
  { m: "GET", r: "expenses/[id]/comments", ok: 200, stranger: true, params: e },
  { m: "POST", r: "expenses/[id]/comments", ok: 201, stranger: true, params: e, body: () => ({ content: "hello" }) },
  { m: "DELETE", r: "comments/[id]", ok: 204, stranger: true, params: (w) => ({ id: w.comment }) },
  { m: "POST", r: "expenses/[id]/receipt", ok: 201, stranger: true, params: e, form: () => fileForm(PNG) },
  { m: "DELETE", r: "expenses/[id]/receipt", ok: 204, stranger: true, params: e, pre: async (w) => void (await receipt(w)) },
  {
    m: "GET", r: "receipts/[id]", ok: 200, stranger: true,
    pre: async (w) => ({ rid: await receipt(w) }), params: (_, x) => ({ id: x.rid! }),
  },
  { m: "GET", r: "balances", ok: 200 },
  { m: "GET", r: "activity", ok: 200 },
];

async function hit(row: Row, w: World, who: "A" | "B" | null, extra: Partial<Parameters<typeof api>[2]> = {}) {
  const x = (await row.pre?.(w)) ?? {};
  const body = who === "B" && row.sBody ? row.sBody(w) : row.body?.(w);
  return api(row.m, row.r, {
    auth: who ? w[who] : null,
    params: row.params?.(w, x),
    query: row.query && { [row.query[0]]: row.query[1](w) },
    body,
    form: row.form?.(),
    ...extra,
  });
}

for (const row of ROWS) {
  const name = `${row.m} /api/${row.r}${row.query ? `?${row.query[0]}=` : ""}`;
  describe(name, () => {
    test("anonymous → 401", async () => {
      const r = await hit(row, await world(), null);
      expect(r.status).toBe(401);
    });
    test(`member → ${row.ok}, no secrets in body`, async () => {
      const r = await hit(row, await world(), "A");
      expect(r.status).toBe(row.ok);
      if (r.headers.get("content-type")?.includes("json")) expect(await r.text()).not.toMatch(SECRET);
    });
    if (row.stranger)
      test("stranger → 404 NOT_FOUND", async () => {
        const r = await hit(row, await world(), "B");
        expect(r.status).toBe(404);
      });
    if (row.m !== "GET") {
      test("cookie + foreign Origin → 403", async () => {
        const r = await hit(row, await world(), "A", { origin: EVIL });
        expect(r.status).toBe(403);
      });
      test("cookie + no Origin → 403", async () => {
        const r = await hit(row, await world(), "A", { origin: null });
        expect(r.status).toBe(403);
      });
    }
  });
}

test("health is public", async () => {
  expect((await api("GET", "health")).status).toBe(200);
});
