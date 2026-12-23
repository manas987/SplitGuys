import { beforeEach, expect, test } from "bun:test";
import { pool } from "../../db/client";
import { recipientKey } from "../../mail/invite";
import { rateLimit } from "../../security/rateLimit";
import { makeExpense, makeFriends, makeGroup, makeUser, resetDb } from "../../test/fixtures";
import { restoreExpense } from "../Expenses/lifecycle";
import { removeMember } from "../Groups/membersService";
import { deleteAccount } from "./deleteAccount";
import { updateMe } from "./meService";

beforeEach(resetDb);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("hunt #59: deleting an account waits for an in-flight expense save instead of deadlocking", async () => {
  const x = await makeUser();
  const writer = await pool().connect();
  try {
    await writer.query("BEGIN");
    await writer.query("SELECT pg_advisory_xact_lock_shared(hashtext('user:' || $1::text))", [x.id]); // lockEligible
    const del = deleteAccount(pool(), x.id).then(() => "ok", (e: { code?: string }) => e.code ?? String(e));
    await sleep(150);
    await writer.query("SELECT 1 FROM users WHERE id = $1 FOR KEY SHARE", [x.id]); // the FK check of its inserts
    await writer.query("COMMIT");
    expect(await del).toBe("ok");
  } finally {
    writer.release();
  }
});

test("hunt #59: removing a member while they delete their account never deadlocks", async () => {
  const [a, x] = [await makeUser(), await makeUser()];
  const g = await makeGroup(a, [x]);
  const results = await Promise.all([
    deleteAccount(pool(), x.id).then(() => "ok", (e: { code?: string; status?: number }) => e.status ?? e.code),
    removeMember(pool(), a.id, g.id, x.id).then(() => "ok", (e: { code?: string; status?: number }) => e.status ?? e.code),
  ]);
  expect(results).not.toContain("40P01");
  expect(results.every((r) => r === "ok" || r === 404 || r === 409)).toBe(true);
});

test("hunt #62: deleting an account replaces its name in edit-history notes, nobody else's", async () => {
  const [a, x] = [await makeUser({ name: "Ann" }), await makeUser({ name: "Xena" })];
  const g = await makeGroup(a, [x]);
  const { id } = await makeExpense({ by: a, participants: [a, x], amountMinor: 100n, groupId: g.id });
  await pool().query("INSERT INTO comments (expense_id, kind, content) VALUES ($1, 'system', 'Shares changed: Ann $1.00 → $0.50, Xena $0.00 → $0.50')", [id]);
  await pool().query("UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [id, a.id]); // out of the ledger, so x can go
  await deleteAccount(pool(), x.id);
  const { rows: c } = await pool().query("SELECT content FROM comments WHERE expense_id = $1", [id]);
  expect(c[0].content).toBe("Shares changed: Ann $1.00 → $0.50, Deleted user $0.00 → $0.50");
});

test("hunt #62: deleting an account drops its invite rate-limit rows", async () => {
  const x = await makeUser();
  await rateLimit(recipientKey(x.email), { limit: 5, windowMs: 86_400_000 });
  await rateLimit(`invite-mail:${x.id}`, { limit: 5, windowMs: 86_400_000 });
  await deleteAccount(pool(), x.id);
  const { rows } = await pool().query("SELECT count(*)::int AS n FROM rate_limits WHERE key LIKE $1 OR key LIKE $2", [`${recipientKey(x.email)}%`, `invite-mail:${x.id}%`]);
  expect(rows[0].n).toBe(0);
});

test("hunt #94: restoring a non-group expense can't recreate a debt between two people who are no longer friends", async () => {
  const [a, b, c] = [await makeUser(), await makeUser(), await makeUser()];
  for (const [x, y] of [[a, b], [a, c], [b, c]] as const) await makeFriends(x, y);
  const e = await makeExpense({ by: a, payerId: b.id, participants: [a, b, c], amountMinor: 300n }); // c owes b
  await pool().query("UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [e.id, a.id]);
  const [lo, hi] = [b.id, c.id].sort();
  await pool().query("DELETE FROM friendships WHERE user_low = $1 AND user_high = $2", [lo, hi]);
  await expect(restoreExpense(pool(), a.id, e.id)).rejects.toMatchObject({ status: 422 });
});

test("hunt #60: a profile edit that waited on the account deletion doesn't put the name back", async () => {
  const u = await makeUser({ name: "Real Name" });
  await pool().query("UPDATE users SET status = 'deleted', name = 'Deleted user', email = 'deleted+' || id || '@invalid' WHERE id = $1", [u.id]);
  await expect(updateMe(pool(), u.id, { name: "Real Name" })).rejects.toThrow();
  expect((await pool().query("SELECT name FROM users WHERE id = $1", [u.id])).rows[0].name).toBe("Deleted user");
});
