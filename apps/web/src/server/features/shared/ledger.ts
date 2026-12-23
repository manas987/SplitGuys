import {
  type BalanceExpense,
  type Money as CoreMoney,
  type Debt,
  type Share,
  expenseDebts,
  pairwiseDebts,
  settleableDebts,
} from "@repo/core";
import type { Money, Debt as WireDebt } from "@repo/validator/responses";
import type { Db } from "../../db/client";

export type LedgerRow = BalanceExpense & { groupId: string | null };
type Row = {
  id: string;
  group_id: string | null;
  currency_code: string;
  user_id: string;
  paid_minor: string;
  owed_minor: string;
};

/**
 * Shares of balance-relevant expenses (not deleted, not in a deleted group):
 * one group's, or every expense `userId` has a share in.
 */
export async function loadLedger(
  db: Db,
  f: { groupId: string } | { userId: string } | { groupIds: string[] },
): Promise<LedgerRow[]> {
  const where =
    "groupId" in f
      ? "e.group_id = $1"
      : "groupIds" in f
        ? "e.group_id = ANY($1::uuid[])"
        : "e.id IN (SELECT expense_id FROM expense_shares WHERE user_id = $1)";
  const { rows } = await db.query<Row>(
    `SELECT e.id, e.group_id, e.currency_code, s.user_id, s.paid_minor, s.owed_minor
     FROM expenses e JOIN expense_shares s ON s.expense_id = e.id
     LEFT JOIN groups g ON g.id = e.group_id
     WHERE ${where} AND e.deleted_at IS NULL AND g.deleted_at IS NULL
     ORDER BY e.id, s.user_id`,
    ["groupId" in f ? f.groupId : "groupIds" in f ? f.groupIds : f.userId],
  );
  const byId = new Map<string, LedgerRow>();
  for (const r of rows) {
    let e = byId.get(r.id);
    if (!e) {
      e = { groupId: r.group_id, currencyCode: r.currency_code, shares: [] };
      byId.set(r.id, e);
    }
    e.shares.push({
      userId: r.user_id,
      paidMinor: BigInt(r.paid_minor),
      owedMinor: BigInt(r.owed_minor),
    } satisfies Share);
  }
  return [...byId.values()];
}

export const money = (m: CoreMoney): Money => ({
  currencyCode: m.currencyCode,
  amountMinor: String(m.amountMinor),
});
export const debt = (d: Debt): WireDebt => ({
  ...d,
  amountMinor: String(d.amountMinor),
});

export type GroupedDebt = Debt & { groupId: string | null };

/** Settleable debts of these groups (whole-group ledgers, current members, simplify setting). */
export async function groupDebts(db: Db, groupIds: string[]): Promise<GroupedDebt[]> {
  if (!groupIds.length) return [];
  const [ledger, { rows }] = await Promise.all([
    loadLedger(db, { groupIds }),
    db.query<{ id: string; simplify: boolean; members: string[] | null }>(
      `SELECT g.id, g.simplify_debts AS simplify, array_agg(m.user_id::text) FILTER (WHERE m.user_id IS NOT NULL) AS members
       FROM groups g LEFT JOIN group_members m ON m.group_id = g.id WHERE g.id = ANY($1::uuid[]) GROUP BY g.id`,
      [groupIds],
    ),
  ]);
  return rows.flatMap((g) =>
    settleableDebts(ledger.filter((e) => e.groupId === g.id), g.members ?? [], g.simplify).map((d) => ({ ...d, groupId: g.id })),
  );
}

/**
 * Every settleable debt that involves `me`: non-group ones pairwise, group ones as the group settles them
 * (so the friend page matches the group page and the payment cap).
 */
export async function myDebts(db: Db, me: string): Promise<GroupedDebt[]> {
  const ledger = await loadLedger(db, { userId: me });
  const groups = [...new Set(ledger.flatMap((e) => (e.groupId ? [e.groupId] : [])))];
  const nonGroup = pairwiseDebts(ledger.filter((e) => e.groupId === null).flatMap((e) => expenseDebts(e.shares, e.currencyCode)))
    .filter((d) => d.fromUserId === me || d.toUserId === me)
    .map((d) => ({ ...d, groupId: null }));
  const inGroups = (await groupDebts(db, groups)).filter((d) => d.fromUserId === me || d.toUserId === me);
  return [...nonGroup, ...inGroups];
}

/**
 * Ids of the newest payments I recorded in a group, or that a friend and I are both in (any group or none), deleted
 * ones too: the server has these, so a queued copy is never applied again (createOnce). Read this BEFORE the
 * balances, so each id is already in them (or deleted); read after, it could name one they lack (B-116).
 * ponytail: newest 20, and one saved between this read and the balances still counts twice until it syncs (ms).
 */
export async function recordedPayments(db: Db, me: string, f: { groupId: string } | { friendId: string }): Promise<string[]> {
  const both = "JOIN expense_shares a ON a.expense_id = e.id AND a.user_id = $1 JOIN expense_shares b ON b.expense_id = e.id AND b.user_id = $2";
  const { rows } = await db.query<{ id: string }>(
    `SELECT e.id FROM expenses e ${"groupId" in f ? "" : both}
     WHERE e.is_payment AND e.created_by = $1 ${"groupId" in f ? "AND e.group_id = $2" : ""}
     ORDER BY e.created_at DESC, e.id DESC LIMIT 20`,
    [me, "groupId" in f ? f.groupId : f.friendId],
  );
  return rows.map((r) => r.id);
}
