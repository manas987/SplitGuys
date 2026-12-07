import { friendBalances, netByCurrency } from "@repo/core";
import { type Db, withTx } from "../../db/client";
import { conflict } from "../../http/errors";
import { DUMMY_HASH, verifyPassword } from "../../security/password";
import { clearKeys } from "../../security/rateLimit";
import { removeMemberIn } from "../Groups/membersService";
import { loadLedger } from "../shared/ledger";

export async function passwordMatches(db: Db, userId: string, password: string): Promise<boolean> {
  const { rows } = await db.query<{ h: string | null }>("SELECT password_hash AS h FROM users WHERE id = $1", [userId]);
  return verifyPassword(rows[0]?.h ?? DUMMY_HASH, password);
}

/**
 * Anonymizes the account; other people's history (expenses, shares, comments, receipts, activity)
 * stays and shows "Deleted user". Requires every balance to be zero: per group, and per person outside groups.
 */
// ponytail: memberships in soft-deleted groups are kept (their ledger is frozen); a restored group
// shows "Deleted user" as a member. Non-group expenses racing this tx aren't locked out.
export async function deleteAccount(db: Db, userId: string): Promise<void> {
  await withTx(async (c) => {
    await c.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    const ledger = await loadLedger(c, { userId });
    const groupIds = new Set(ledger.map((e) => e.groupId));
    const unsettled = [...groupIds].some((g) => {
      const part = ledger.filter((e) => e.groupId === g);
      return g === null
        ? [...friendBalances(part, userId).values()].some((m) => m.length)
        : [...netByCurrency(part).values()].some((nets) => nets.get(userId));
    });
    if (unsettled) throw conflict("BALANCES_NOT_SETTLED", "Settle up with everyone before deleting your account");

    const { rows } = await c.query<{ id: string }>(
      `SELECT m.group_id AS id FROM group_members m JOIN groups g ON g.id = m.group_id
       WHERE m.user_id = $1 AND g.deleted_at IS NULL`,
      [userId],
    );
    for (const g of rows) await removeMemberIn(c, userId, g.id, userId);
    await c.query("DELETE FROM friendships WHERE user_low = $1 OR user_high = $1", [userId]);
    await c.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    await c.query("DELETE FROM password_resets WHERE user_id = $1", [userId]);
    const { email } = (await c.query<{ email: string }>("SELECT email FROM users WHERE id = $1", [userId])).rows[0]!;
    for (const k of [`login-fail:${email}`, `forgot-password-email:${email}`]) await clearKeys(k, c);
    // friend_added is the only activity that snapshots a user's name (others store ids, resolved at read time).
    await c.query(
      `UPDATE activities SET payload = jsonb_set(payload, '{name}', '"Deleted user"')
       WHERE type = 'friend_added' AND payload->>'userId' = $1::text AND payload ? 'name'`,
      [userId],
    );
    await c.query(
      `UPDATE users SET name = 'Deleted user', email = 'deleted+' || id || '@invalid', password_hash = NULL,
         status = 'deleted', updated_at = now() WHERE id = $1`,
      [userId],
    );
  });
}
