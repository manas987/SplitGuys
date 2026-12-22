import { beforeEach, expect, test } from "bun:test";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { DELETE as delRoute, GET as meGet } from "@/app/api/me/route";
import { POST as addFriendRoute } from "@/app/api/friends/route";
import { pool } from "../../db/client";
import { clearSessionCookie } from "../../http/cookies";
import { authed, makeExpense, makeFriends, makeGroup, makeUser, resetDb, resetRateLimits, type TestUser } from "../../test/fixtures";
import { call, errCode } from "../../test/http";
import { issueCode } from "../EmailAuth/emailAuthService";
import { findOrInvite } from "../shared/users";

beforeEach(async () => {
  await resetDb();
  await resetRateLimits();
});

const del = (as: { cookie?: string; bearer?: string }, code: string, headers?: Record<string, string>) =>
  call(delRoute, { method: "DELETE", body: { code }, as, headers });
/** A fresh emailed code for the user (what auth.start would mail). */
const codeOf = (u: { email: string }) => issueCode(pool(), u.email);
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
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
  const r = await del({ cookie: s.cookie }, await codeOf(a));
  expect(r.status).toBe(204);
  expect(r.headers.get("set-cookie")).toBe(clearSessionCookie());

  const u = await one("SELECT name, email, status FROM users WHERE id = $1", [a.id]);
  expect(u).toEqual({ name: "Deleted user", email: `deleted+${a.id}@invalid`, status: "deleted" });
  expect(await count("email_codes WHERE email = $1", [a.email])).toBe(0);
  expect(await count("sessions WHERE user_id = $1", [a.id])).toBe(0);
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
  expect((await del({ cookie: (await authed(a)).cookie }, await codeOf(a))).status).toBe(204);
  const names = (await pool().query("SELECT payload->>'name' AS n FROM activities WHERE type = 'friend_added' ORDER BY n")).rows.map((r) => r.n);
  expect(names).toEqual(["Carol", "Deleted user"]);
  expect(JSON.stringify((await pool().query("SELECT payload FROM activities")).rows)).not.toContain("Realname");
});

test("rate-limit rows carrying the user's email are removed (privacy page: IP-only rows expire within 1 h)", async () => {
  const a = await makeUser();
  const s = await authed(a);
  await del({ cookie: s.cookie }, wrong(await codeOf(a))); // code-fail:<email>
  await pool().query("INSERT INTO rate_limits VALUES ($1, now() + interval '1 hour', 1), ('auth-code-email:other@x.io', now() + interval '1 hour', 1)", [`auth-code-email:${a.email}|1.2.3.4`]);
  expect((await del({ cookie: s.cookie }, await codeOf(a))).status).toBe(204);
  const keys = (await pool().query("SELECT key FROM rate_limits WHERE key LIKE '%@%'")).rows.map((r) => r.key);
  expect(keys).toEqual(["auth-code-email:other@x.io"]);
});

test("signing in with the old email makes a fresh account (claims a new invite, never the deleted row)", async () => {
  const { a, b } = await settledWorld();
  expect((await del({ cookie: (await authed(a)).cookie }, await codeOf(a))).status).toBe(204);

  const bob = await authed(b);
  const added = await call(addFriendRoute, { body: { email: a.email, name: "New Alice" }, as: { cookie: bob.cookie } });
  expect(added.status).toBe(201);
  const invited = ((await added.json()) as { user: { id: string; status: string } }).user;
  expect(invited.id).not.toBe(a.id);
  expect(invited.status).toBe("invited");

  const s = await call(verifyRoute, { body: { email: a.email, code: await codeOf(a), name: "Alice 2" } });
  expect(((await s.json()) as { user: { id: string } }).user.id).toBe(invited.id); // claims the new invite, not the deleted row
  expect(findOrInvite(pool(), `deleted+${a.id}@invalid`, "X")).rejects.toThrow();
});

async function expectUnsettled(a: TestUser) {
  const s = await authed(a);
  const r = await del({ cookie: s.cookie }, await codeOf(a));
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

test("409 unsettled keeps the emailed code, so it still works after settling up (B-30)", async () => {
  const a = await makeUser();
  const b = await makeUser();
  const g = await makeGroup(a, [b]);
  await makeExpense({ by: b, participants: [a, b], groupId: g.id });
  const s = await authed(a);
  const code = await codeOf(a);
  expect((await del({ cookie: s.cookie }, code)).status).toBe(409);
  expect(await count("email_codes WHERE email = $1", [a.email])).toBe(1);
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

test("wrong code → 400 INVALID_CODE (session untouched); counts toward the daily wrong-guess cap", async () => {
  const a = await makeUser();
  const s = await authed(a);
  const code = await codeOf(a);
  const r = await del({ cookie: s.cookie }, wrong(code));
  expect(r.status).toBe(400);
  expect(await errCode(r)).toBe("INVALID_CODE");
  expect(r.headers.get("set-cookie")).toBeNull();
  expect((await one("SELECT count FROM rate_limits WHERE key = $1", [`code-fail:${a.email}`])).count).toBe(1);
  expect((await del({ cookie: s.cookie }, code)).status).toBe(204); // the right code still works
});

test("unauthenticated → 401; foreign Origin → 403; bearer (mobile) works without Origin", async () => {
  const a = await makeUser();
  expect((await del({}, await codeOf(a))).status).toBe(401);
  const s = await authed(a);
  expect((await del({ cookie: s.cookie }, await codeOf(a), { origin: "https://evil.example" })).status).toBe(403);
  const mobile = new Request("http://localhost/api/me", {
    method: "DELETE",
    headers: { "content-type": "application/json", authorization: s.bearer },
    body: JSON.stringify({ code: await codeOf(a) }),
  });
  expect((await delRoute(mobile)).status).toBe(204);
});

test("audit: a deleted user in a restored group can't be put in a new expense (422)", async () => {
  const { a, b, g } = await settledWorld();
  await pool().query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [g.id, a.id]);
  expect((await del({ cookie: (await authed(b)).cookie }, await codeOf(b))).status).toBe(204);
  await pool().query("UPDATE groups SET deleted_at = NULL, deleted_by = NULL WHERE id = $1", [g.id]);
  const { createExpense } = await import("../Expenses/expensesService");
  const { ExpenseInput } = await import("@repo/validator");
  const body = ExpenseInput.parse({ groupId: g.id, description: "x", amountMinor: "100", currencyCode: "USD", date: "2026-12-01",
    payers: [{ userId: a.id, amountMinor: "100" }], split: { type: "equal", userIds: [a.id, b.id] } });
  expect(await createExpense(pool(), a.id, body).then(() => "ok", (e) => e.code)).toBe("NOT_PARTICIPANT_ELIGIBLE");
});

test("audit: the last member deleting their account deletes the now-empty group (its invite link dies)", async () => {
  const a = await makeUser();
  const g = await makeGroup(a, []);
  expect((await del({ cookie: (await authed(a)).cookie }, await codeOf(a))).status).toBe(204);
  expect((await one("SELECT deleted_at FROM groups WHERE id = $1", [g.id])).deleted_at).not.toBeNull();
});
