import type { Db } from "../../db/client";
import { MAX_PEOPLE } from "@repo/core";
import { conflict, notFound } from "../../http/errors";

/** SQL predicate: expense `e` is visible to user $n (has a share, or is a current member of its group). */
export const visibleTo = (n: number) =>
  `(EXISTS (SELECT 1 FROM expense_shares vs WHERE vs.expense_id = e.id AND vs.user_id = $${n})
    OR EXISTS (SELECT 1 FROM group_members vm WHERE vm.group_id = e.group_id AND vm.user_id = $${n}))`;

export type GroupRow = {
  id: string;
  name: string;
  type: "home" | "trip" | "couple" | "other";
  simplifyDebts: boolean;
  defaultCurrency: string;
  deletedAt: string | null;
  coverUrl: string | null;
};

export const GROUP_COLS = `g.id, g.name, g.type, g.simplify_debts AS "simplifyDebts",
  g.default_currency AS "defaultCurrency", to_json(g.deleted_at)#>>'{}' AS "deletedAt",
  CASE WHEN g.cover_key IS NULL THEN NULL ELSE '/api/groups/' || g.id || '/cover?v=' || left(md5(g.cover_key), 8) END AS "coverUrl"`;

/**
 * The group if `userId` is a current member (deleted groups included), else 404.
 * `lock` (inside a write tx): FOR SHARE on the membership row, so a concurrent removal
 * either waits for this tx or is seen here (no check-then-act race).
 * `"group"`: also locks the group row, for writes to the group itself (settings, cover, members): they wait for a
 * concurrent delete and then see `deletedAt` (hunt #65). Expense writes don't need it: delete waits for them.
 */
export async function requireMember(
  db: Db,
  groupId: string,
  userId: string,
  lock: boolean | "group" = false,
): Promise<GroupRow> {
  const { rows } = await db.query<GroupRow>(
    `SELECT ${GROUP_COLS} FROM groups g
     JOIN group_members m ON m.group_id = g.id AND m.user_id = $2 WHERE g.id = $1
     ${lock === "group" ? "FOR SHARE OF m FOR NO KEY UPDATE OF g" : lock ? "FOR SHARE OF m" : ""}`,
    [groupId, userId],
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function memberIds(db: Db, groupId: string): Promise<string[]> {
  const { rows } = await db.query<{ user_id: string }>(
    "SELECT user_id FROM group_members WHERE group_id = $1 ORDER BY user_id",
    [groupId],
  );
  return rows.map((r) => r.user_id);
}

export const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

/** SQL subquery: ids of user $1's friends (friendships store each pair once, ordered). */
export const FRIEND_IDS = "SELECT CASE WHEN user_low = $1 THEN user_high ELSE user_low END FROM friendships WHERE $1 IN (user_low, user_high)";

export async function areFriends(
  db: Db,
  a: string,
  b: string,
): Promise<boolean> {
  const { rowCount } = await db.query(
    "SELECT 1 FROM friendships WHERE user_low = $1 AND user_high = $2",
    pair(a, b),
  );
  return rowCount === 1;
}

/** Ids among `ids` that are friends of `userId`. */
export async function friendsAmong(
  db: Db,
  userId: string,
  ids: string[],
): Promise<Set<string>> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT CASE WHEN user_low = $1 THEN user_high ELSE user_low END AS id FROM friendships
     WHERE (user_low = $1 AND user_high = ANY($2::uuid[])) OR (user_high = $1 AND user_low = ANY($2::uuid[]))`,
    [userId, ids],
  );
  return new Set(rows.map((r) => r.id));
}

/** Creates the friendship if missing; true when it was created. */
export async function befriend(db: Db, a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const { rowCount } = await db.query(
    "INSERT INTO friendships (user_low, user_high) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    pair(a, b),
  );
  return rowCount === 1;
}

/**
 * Per-user advisory locks for the rest of the tx, taken in id order (no deadlocks).
 * Shared: writes that move balances (expenses, payments). Exclusive: balance checks that must see
 * every write (leave/remove member, delete group, remove friend, delete account).
 */
export async function lockUsers(c: Db, ids: string[], exclusive = false): Promise<void> {
  const fn = exclusive ? "pg_advisory_xact_lock" : "pg_advisory_xact_lock_shared";
  for (const id of [...new Set(ids)].sort()) await c.query(`SELECT ${fn}(hashtext('user:' || $1::text))`, [id]);
}

/**
 * Before linking someone (friend, member, import): wait for their in-flight account deletion (it holds the exclusive
 * lock), then refuse a deleted account, so a just-deleted user is never re-linked (hunt #58).
 */
export async function lockActiveUsers(c: Db, ids: string[]): Promise<void> {
  await lockUsers(c, ids);
  const { rowCount } = await c.query("SELECT 1 FROM users WHERE id = ANY($1::uuid[]) AND status = 'deleted'", [ids]);
  if (rowCount) throw notFound();
}

/** A group holds at most MAX_PEOPLE members (every expense can include all of them). */
export async function requireRoom(c: Db, groupId: string, adding = 1): Promise<void> {
  const { rows } = await c.query<{ n: number }>("SELECT count(*)::int AS n FROM group_members WHERE group_id = $1", [groupId]);
  if (rows[0]!.n + adding > MAX_PEOPLE) throw conflict("GROUP_FULL", `A group can have at most ${MAX_PEOPLE} members`);
}

/** Friends, or people I share a group or an expense with: their friend page and shared list open (B-10). */
export async function canSeeUser(db: Db, me: string, other: string): Promise<boolean> {
  if (me === other) return false;
  const { rowCount } = await db.query(
    `SELECT 1 WHERE EXISTS (SELECT 1 FROM friendships WHERE user_low = least($1::uuid, $2::uuid) AND user_high = greatest($1::uuid, $2::uuid))
       OR EXISTS (SELECT 1 FROM group_members a JOIN group_members b ON b.group_id = a.group_id
                  JOIN groups g ON g.id = a.group_id AND g.deleted_at IS NULL
                  WHERE a.user_id = $1 AND b.user_id = $2)
       OR EXISTS (SELECT 1 FROM expense_shares a JOIN expense_shares b ON b.expense_id = a.expense_id
                  JOIN expenses e ON e.id = a.expense_id AND e.deleted_at IS NULL
                  LEFT JOIN groups g ON g.id = e.group_id
                  WHERE a.user_id = $1 AND b.user_id = $2 AND g.deleted_at IS NULL)`,
    [me, other],
  );
  return rowCount === 1;
}
