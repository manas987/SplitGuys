import { beforeEach, expect, test } from "bun:test";
import { POST as signupRoute } from "@/app/api/auth/signup/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { DELETE as delRoute, GET as meGet } from "@/app/api/me/route";
import { POST as addFriendRoute } from "@/app/api/friends/route";
import { pool } from "../../db/client";
import { clearSessionCookie } from "../../http/cookies";
import { authed, makeExpense, makeFriends, makeGroup, makeUser, resetDb, resetRateLimits, type TestUser } from "../../test/fixtures";
import { call, errCode } from "../../test/http";
import { findOrInvite } from "../shared/users";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

const del = (as: { cookie?: string; bearer?: string }, password: string, headers?: Record<string, string>) =>
  call(delRoute, { method: "DELETE", body: { password }, as, headers });
const one = async (sql: string, args: unknown[] = []) => (await pool().query(sql, args)).rows[0];
const count = async (sql: string, args: unknown[]) => Number((await one(`SELECT count(*) AS n FROM ${sql}`, args)).n);

/** a ↔ b: a group expense + a non-group expense, both settled back to zero. */
async function settledWorld() {
  const a = await makeUser({ name: "Alice" });
  const b = await makeUser({ name: "Bob" });
  await makeFriends(a, b);
  const g = await makeGroup(a, [b]);
  const e = await makeExpense({ by: a, participants: [a, b], groupId: g.id }); // b owes a 5.00 in g
  await makeExpense({ by: b, participants: [a], amountMinor: 500n, groupId: g.id }); // settles g
  await makeExpense({ by: a, participants: [a, b], amountMinor: 200n }); // b owes a 1.00, non-group
  await makeExpense({ by: b, participants: [a], amountMinor: 100n }); // settles non-group
  await pool().query("INSERT INTO comments (expense_id, user_id, kind, content) VALUES ($1, $2, 'user', 'hi')", [e.id, a.id]);
  return { a, b, g, e };
}

test("settled user → 204, session cookie cleared, row anonymized, access gone; others' history intact", async () => {
  const { a, b, g, e } = await settledWorld();
  const s = await authed(a);
  const other = await authed(a);
  await pool().query(
    "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, '\\x01', now() + interval '1 hour')",
    [a.id],
  );
  const r = await del({ cookie: s.cookie }, a.password);
  expect(r.status).toBe(204);
  expect(r.headers.get("set-cookie")).toBe(clearSessionCookie());

  const u = await one("SELECT name, email, status, password_hash FROM users WHERE id = $1", [a.id]);
  expect(u).toEqual({ name: "Deleted user", email: `deleted+${a.id}@invalid`, status: "deleted", password_hash: null });
  for (const t of ["sessions", "password_resets"]) expect(await count(`${t} WHERE user_id = $1`, [a.id])).toBe(0);
  expect(await count("friendships WHERE $1 IN (user_low, user_high)", [a.id])).toBe(0);
  expect(await count("group_members WHERE user_id = $1", [a.id])).toBe(0);
  expect((await call(meGet, { as: { bearer: other.bearer } })).status).toBe(401); // every device logged out

  // History stays: expenses, shares, comments; activity records the group departure.
  expect(await count("expense_shares WHERE user_id = $1", [a.id])).toBe(4);
  expect(await count("comments WHERE user_id = $1 AND expense_id = $2", [a.id, e.id])).toBe(1);
  expect(await count("activities WHERE type = 'member_removed' AND group_id = $1", [g.id])).toBe(1);
  expect(await count("group_members WHERE group_id = $1 AND user_id = $2", [g.id, b.id])).toBe(1);
});

test("activity payloads that embed the user's name are scrubbed", async () => {
  const a = await makeUser({ name: "Alice Realname" });
  const b = await makeUser({ name: "Bob" });
  const bob = await authed(b);
  expect((await call(addFriendRoute, { body: { email: a.email }, as: { cookie: bob.cookie } })).status).toBe(201);
  expect((await call(addFriendRoute, { body: { email: "c@example.com", name: "Carol" }, as: { cookie: bob.cookie } })).status).toBe(201);
  expect((await del({ cookie: (await authed(a)).cookie }, a.password)).status).toBe(204);
  const names = (await pool().query("SELECT payload->>'name' AS n FROM activities WHERE type = 'friend_added' ORDER BY n")).rows.map((r) => r.n);
  expect(names).toEqual(["Carol", "Deleted user"]);
  expect(JSON.stringify((await pool().query("SELECT payload FROM activities")).rows)).not.toContain("Realname");
});

test("rate-limit rows carrying the user's email are removed (privacy page: IP-only rows expire within 1 h)", async () => {
  const a = await makeUser();
  const s = await authed(a);
  await del({ cookie: s.cookie }, "wrong-pass"); // login-fail:<email>|local
  await pool().query("INSERT INTO rate_limits VALUES ($1, now() + interval '1 hour', 1), ('forgot-password-email:other@x.io', now() + interval '1 hour', 1)", [`forgot-password-email:${a.email}|1.2.3.4`]);
  expect((await del({ cookie: s.cookie }, a.password)).status).toBe(204);
  const keys = (await pool().query("SELECT key FROM rate_limits WHERE key LIKE '%@%'")).rows.map((r) => r.key);
  expect(keys).toEqual(["forgot-password-email:other@x.io"]);
});

test("deleted user can't log in; signup with the old email makes a fresh account; friend-add doesn't resurrect", async () => {
  const { a, b } = await settledWorld();
  expect((await del({ cookie: (await authed(a)).cookie }, a.password)).status).toBe(204);
  const login = await call(loginRoute, { body: { email: a.email, password: a.password } });
  expect(login.status).toBe(401);
  expect(await errCode(login)).toBe("INVALID_CREDENTIALS");

  const bob = await authed(b);
  const added = await call(addFriendRoute, { body: { email: a.email, name: "New Alice" }, as: { cookie: bob.cookie } });
  expect(added.status).toBe(201);
  const invited = ((await added.json()) as { user: { id: string; status: string } }).user;
  expect(invited.id).not.toBe(a.id);
  expect(invited.status).toBe("invited");

  const s = await call(signupRoute, { body: { name: "Alice 2", email: a.email, password: "longpassword" } });
  expect(s.status).toBe(201);
  expect(((await s.json()) as { user: { id: string } }).user.id).toBe(invited.id); // claims the new invite, not the deleted row
  expect(findOrInvite(pool(), `deleted+${a.id}@invalid`, "X")).rejects.toThrow();
});

async function expectUnsettled(a: TestUser) {
  const s = await authed(a);
  const r = await del({ cookie: s.cookie }, a.password);
  expect(r.status).toBe(409);
  expect(await errCode(r)).toBe("BALANCES_NOT_SETTLED");
  expect((await one("SELECT status FROM users WHERE id = $1", [a.id])).status).toBe("active");
  expect((await call(meGet, { as: { cookie: s.cookie } })).status).toBe(200);
}

test("non-zero group balance → 409 BALANCES_NOT_SETTLED, nothing changes", async () => {
  const a = await makeUser();
  const b = await makeUser();
  const g = await makeGroup(a, [b]);
  await makeExpense({ by: b, participants: [a, b], groupId: g.id }); // a owes b
  await expectUnsettled(a);
  expect(await count("group_members WHERE user_id = $1", [a.id])).toBe(1);
});

test("non-zero non-group balance → 409 (even when it nets to zero across friends)", async () => {
  const a = await makeUser();
  const b = await makeUser();
  const c = await makeUser();
  await makeFriends(a, b);
  await makeExpense({ by: a, participants: [b], amountMinor: 500n }); // b owes a 5
  await makeExpense({ by: c, participants: [a], amountMinor: 500n }); // a owes c 5 → a's total is 0
  await expectUnsettled(a);
  expect(await count("friendships WHERE $1 IN (user_low, user_high)", [a.id])).toBe(1);
});

test("group balances that cancel across groups still block; so does another currency", async () => {
  const a = await makeUser();
  const b = await makeUser();
  const g1 = await makeGroup(a, [b]);
  const g2 = await makeGroup(a, [b]);
  await makeExpense({ by: a, participants: [b], amountMinor: 500n, groupId: g1.id });
  await makeExpense({ by: b, participants: [a], amountMinor: 500n, groupId: g2.id });
  await expectUnsettled(a);
  await pool().query("DELETE FROM expenses"); // cascade shares
  await makeExpense({ by: a, participants: [b], amountMinor: 500n, currencyCode: "EUR" });
  await expectUnsettled(a);
});

test("wrong password → 401 INVALID_CREDENTIALS (not UNAUTHENTICATED), counts toward the login lockout", async () => {
  const a = await makeUser();
  const s = await authed(a);
  const r = await del({ cookie: s.cookie }, "wrong-pass");
  expect(r.status).toBe(401);
  expect(await errCode(r)).toBe("INVALID_CREDENTIALS");
  expect(r.headers.get("set-cookie")).toBeNull(); // session untouched
  for (let i = 0; i < 4; i++) await del({ cookie: s.cookie }, "wrong-pass");
  const locked = await del({ cookie: s.cookie }, a.password);
  expect(locked.status).toBe(429);
  expect(locked.headers.get("retry-after")).toBeTruthy();
  expect((await call(loginRoute, { body: { email: a.email, password: a.password } })).status).toBe(429);
  expect((await one("SELECT status FROM users WHERE id = $1", [a.id])).status).toBe("active");
}, 30_000);

test("unauthenticated → 401; foreign Origin → 403; bearer (mobile) works without Origin", async () => {
  const a = await makeUser();
  expect((await del({}, a.password)).status).toBe(401);
  const s = await authed(a);
  expect((await del({ cookie: s.cookie }, a.password, { origin: "https://evil.example" })).status).toBe(403);
  const mobile = new Request("http://localhost/api/me", {
    method: "DELETE",
    headers: { "content-type": "application/json", authorization: s.bearer },
    body: JSON.stringify({ password: a.password }),
  });
  expect((await delRoute(mobile)).status).toBe(204);
});
