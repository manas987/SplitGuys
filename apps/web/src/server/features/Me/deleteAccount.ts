import { type Db, withTx } from "../../db/client";
import { conflict } from "../../http/errors";
import { clearKeys } from "../../security/rateLimit";
import { removeMemberIn } from "../Groups/membersService";
import { lockUsers } from "../shared/access";
import { myDebts } from "../shared/ledger";

/**
 * Anonymizes the account; other people's history (expenses, shares, comments, receipts, activity)
 * stays and shows "Deleted user". Requires no settleable debt left: in any group (pairwise unless the group
 * settles on nets) or with anyone outside groups, so nobody is left with a debt they can never pay.
 */
// Memberships in soft-deleted groups are kept (their ledger is frozen and settled, since only settled groups can
// be deleted); a restored group shows "Deleted user" as a member, who is never eligible for new expenses.
export async function deleteAccount(db: Db, userId: string): Promise<void> {
  await withTx(async (c) => {
    // Lock order everywhere: user advisory locks, then rows (hunt #59). In-flight expenses involving me land first,
    // then count. NO KEY UPDATE: a writer's FK check (KEY SHARE) on this row must not wait on us.
    await lockUsers(c, [userId], true);
    await c.query("SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE", [userId]);
    const unsettled = (await myDebts(c, userId)).length > 0;
    if (unsettled) throw conflict("BALANCES_NOT_SETTLED", "Settle up with everyone before deleting your account");

    const { rows } = await c.query<{ id: string }>(
      `SELECT m.group_id AS id FROM group_members m JOIN groups g ON g.id = m.group_id
       WHERE m.user_id = $1 AND g.deleted_at IS NULL`,
      [userId],
    );
    for (const g of rows) await removeMemberIn(c, userId, g.id, userId);
    // A group nobody is left in can't be deleted by anyone, and its invite link would still let people in.
    await c.query(
      `UPDATE groups g SET deleted_at = now(), deleted_by = $2 WHERE g.id = ANY($1::uuid[]) AND g.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id)`,
      [rows.map((r) => r.id), userId],
    );
    await c.query("DELETE FROM friendships WHERE user_low = $1 OR user_high = $1", [userId]);
    await c.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
    const { email } = (await c.query<{ email: string }>("SELECT email FROM users WHERE id = $1", [userId])).rows[0]!;
    for (const k of [`code-fail:${email}`, `auth-code-email:${email}`]) await clearKeys(k, c);
    await c.query("DELETE FROM email_codes WHERE email = $1", [email]);
    // Activities that snapshot a user's name (friend_added `name`, member added/removed `memberName`); the rest
    // store ids, resolved at read time.
    await c.query(
      `UPDATE activities SET payload = jsonb_set(payload, '{name}', '"Deleted user"')
       WHERE type = 'friend_added' AND payload->>'userId' = $1::text AND payload ? 'name'`,
      [userId],
    );
    await c.query(
      `UPDATE activities SET payload = jsonb_set(payload, '{memberName}', '"Deleted user"')
       WHERE type IN ('member_added', 'member_removed') AND payload->>'userId' = $1::text AND payload ? 'memberName'`,
      [userId],
    );
    await c.query(
      `UPDATE users SET name = 'Deleted user', email = 'deleted+' || id || '@invalid',
         status = 'deleted', updated_at = now() WHERE id = $1`,
      [userId],
    );
  });
}
