import type { Db } from "../../db/client";
import { notFound } from "../../http/errors";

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
};

export const GROUP_COLS = `g.id, g.name, g.type, g.simplify_debts AS "simplifyDebts",
  g.default_currency AS "defaultCurrency", to_json(g.deleted_at)#>>'{}' AS "deletedAt"`;

/**
 * The group if `userId` is a current member (deleted groups included), else 404.
 * `lock` (inside a write tx): FOR SHARE on the membership row, so a concurrent removal
 * either waits for this tx or is seen here (no check-then-act race).
 */
export async function requireMember(
  db: Db,
  groupId: string,
  userId: string,
  lock = false,
): Promise<GroupRow> {
  const { rows } = await db.query<GroupRow>(
    `SELECT ${GROUP_COLS} FROM groups g
     JOIN group_members m ON m.group_id = g.id AND m.user_id = $2 WHERE g.id = $1
     ${lock ? "FOR SHARE OF m" : ""}`,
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

const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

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
