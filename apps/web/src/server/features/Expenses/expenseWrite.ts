import { type Share, netOf } from "@repo/core";
import type { ActivityType } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { notEligible, notFound } from "../../http/errors";
import { stringify } from "../../http/json";
import { friendsAmong, lockUsers, memberIds, requireMember, visibleTo } from "../shared/access";
import { logActivity } from "../shared/activity";

export type ExpenseData = {
  /** Client-chosen id for a new expense (retry-safe creates). */
  id?: string;
  groupId: string | null;
  description: string;
  details?: string | null;
  category: string;
  amountMinor: bigint;
  currencyCode: string;
  date: string;
  splitType: string; // 'payment' marks a payment
  splitInput: unknown;
  shares: Share[];
};

export type Visible = {
  id: string;
  groupId: string | null;
  isPayment: boolean;
  description: string;
  amountMinor: string;
  currencyCode: string;
  date: string;
};

/** The expense if visible to `me` (share or current group member), else 404. */
export async function requireVisible(db: Db, expenseId: string, me: string, lock = false): Promise<Visible & { deleted: boolean }> {
  const { rows } = await db.query<Visible & { deleted: boolean }>(
    `SELECT e.id, e.group_id AS "groupId", e.is_payment AS "isPayment", e.description,
       e.amount_minor AS "amountMinor", e.currency_code AS "currencyCode", e.date::text AS date,
       e.deleted_at IS NOT NULL AS deleted
     FROM expenses e WHERE e.id = $1 AND ${visibleTo(2)} ${lock ? "FOR UPDATE OF e" : ""}`,
    [expenseId, me],
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}

/**
 * The expense if `me` may change it, else 404: group expense → I'm a current member of the
 * (non-deleted) group; non-group → I have a share. Removed members keep read access only.
 * `lock` (inside a tx): FOR UPDATE on the expense row.
 */
export async function requireWritable(
  db: Db, expenseId: string, me: string, o: { live?: boolean; lock?: boolean } = {},
): Promise<Visible & { deleted: boolean }> {
  const e = await requireVisible(db, expenseId, me, o.lock);
  // `live`: edits, comments and receipts need a non-deleted expense (restore it first).
  if (o.live && e.deleted) throw notFound();
  if (e.groupId && (await requireMember(db, e.groupId, me)).deletedAt) throw notFound();
  return e;
}

/**
 * §5 eligibility. Group: I'm a member (else 404) and so is everyone involved (else 422).
 * Non-group: I'm involved and everyone else is my friend (else 422).
 * Call inside the write tx: involved membership rows are locked FOR SHARE so a concurrent
 * removal waits for (and then re-checks balances against) this expense.
 */
export async function checkEligibility(c: Db, me: string, groupId: string | null, userIds: string[]): Promise<void> {
  if (groupId) {
    const g = await requireMember(c, groupId, me, true);
    if (g.deletedAt) throw notFound();
    // A deleted account keeps its memberships in deleted groups, so a restored group still lists them: never eligible.
    const { rowCount } = await c.query(
      `SELECT 1 FROM group_members m JOIN users u ON u.id = m.user_id AND u.status <> 'deleted'
       WHERE m.group_id = $1 AND m.user_id = ANY($2::uuid[]) FOR SHARE OF m`,
      [groupId, userIds],
    );
    if (rowCount !== new Set(userIds).size) throw notEligible("Everyone in the expense must be a group member");
    return;
  }
  if (!userIds.includes(me)) throw notEligible("You must be a payer or participant");
  const others = userIds.filter((id) => id !== me);
  const friends = await friendsAmong(c, me, others);
  if (others.some((id) => !friends.has(id))) throw notEligible("Everyone in the expense must be your friend");
}

/**
 * Eligibility, then the shared per-user locks (after the row locks: same order as removals, no deadlock), then
 * eligibility again: a delete group / remove friend / delete account that held the exclusive lock while this
 * write waited has committed by now, and must win (404/422) rather than leave a balance nobody can settle.
 */
export async function lockEligible(c: Db, me: string, groupId: string | null, userIds: string[], alsoLock: string[] = []): Promise<void> {
  await checkEligibility(c, me, groupId, userIds);
  await lockUsers(c, [...userIds, ...alsoLock]);
  await checkEligibility(c, me, groupId, userIds);
}

/** Insert (or full-replace when `id` is given) the expense row and its shares. Returns the id. */
export async function writeExpense(c: Db, me: string, d: ExpenseData, id?: string): Promise<string> {
  let before: string[] = []; // on edit: who was already on it
  const vals = [
    d.groupId, d.description, d.details ?? null, d.category, String(d.amountMinor), d.currencyCode, d.date,
    d.splitType === "payment", d.splitType, stringify(d.splitInput), me,
  ];
  if (id) {
    await c.query(
      `UPDATE expenses SET group_id = $1, description = $2, details = $3, category = $4, amount_minor = $5,
         currency_code = $6, date = $7, is_payment = $8, split_type = $9, split_input = $10::jsonb,
         updated_by = $11, updated_at = now() WHERE id = $12`,
      [...vals, id],
    );
    const gone = await c.query<{ user_id: string }>("DELETE FROM expense_shares WHERE expense_id = $1 RETURNING user_id", [id]);
    before = gone.rows.map((r) => r.user_id);
  } else {
    const { rows } = await c.query<{ id: string }>(
      `INSERT INTO expenses (id, group_id, description, details, category, amount_minor, currency_code, date,
         is_payment, split_type, split_input, created_by, updated_by)
       VALUES (COALESCE($12::uuid, gen_random_uuid()), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $11) RETURNING id`,
      [...vals, d.id ?? null],
    );
    id = rows[0]!.id;
  }
  await c.query(
    `INSERT INTO expense_shares (expense_id, user_id, paid_minor, owed_minor)
     SELECT $1, unnest($2::uuid[]), unnest($3::bigint[]), unnest($4::bigint[])`,
    [id, d.shares.map((s) => s.userId), d.shares.map((s) => String(s.paidMinor)), d.shares.map((s) => String(s.owedMinor))],
  );
  // Non-group expenses befriend every pair of participants (as in the original Splitwise app). On an edit only
  // pairs with someone new: a typo fix must not re-create a friendship two settled people removed (hunt #5).
  if (!d.groupId)
    await c.query(
      `INSERT INTO friendships (user_low, user_high) SELECT a, b FROM unnest($1::uuid[]) a, unnest($1::uuid[]) b
       WHERE a < b AND NOT (a = ANY($2::uuid[]) AND b = ANY($2::uuid[])) ON CONFLICT DO NOTHING`,
      [d.shares.map((s) => s.userId), before],
    );
  return id;
}

/** Activity for an expense event; visible to everyone with a share now ∪ current group members ∪ `extra`. */
export async function logExpenseActivity(
  c: Db,
  me: string,
  type: ActivityType,
  expenseId: string,
  extra: string[] = [],
  more: Record<string, unknown> = {},
  ping: string[] = [],
) {
  const { rows } = await c.query<{ group_id: string | null; description: string; amount_minor: string; currency_code: string }>(
    "SELECT group_id, description, amount_minor, currency_code FROM expenses WHERE id = $1",
    [expenseId],
  );
  const e = rows[0]!;
  const shares = await c.query<{ user_id: string; paid_minor: string; owed_minor: string }>(
    "SELECT user_id, paid_minor, owed_minor FROM expense_shares WHERE expense_id = $1",
    [expenseId],
  );
  const nets = netOf(shares.rows.map((s) => ({ userId: s.user_id, paidMinor: BigInt(s.paid_minor), owedMinor: BigInt(s.owed_minor) })));
  const members = e.group_id ? await memberIds(c, e.group_id) : [];
  await logActivity(c, {
    actorId: me,
    type,
    groupId: e.group_id,
    expenseId,
    payload: { description: e.description, amountMinor: e.amount_minor, currencyCode: e.currency_code, netByUser: Object.fromEntries(nets), ...more },
    visibleTo: [...shares.rows.map((s) => s.user_id), ...members, ...extra],
    ping,
  });
}
