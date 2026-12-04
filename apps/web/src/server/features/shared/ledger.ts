import type {
  BalanceExpense,
  Money as CoreMoney,
  Debt,
  Share,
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
  f: { groupId: string } | { userId: string },
): Promise<LedgerRow[]> {
  const where =
    "groupId" in f
      ? "e.group_id = $1"
      : "e.id IN (SELECT expense_id FROM expense_shares WHERE user_id = $1)";
  const { rows } = await db.query<Row>(
    `SELECT e.id, e.group_id, e.currency_code, s.user_id, s.paid_minor, s.owed_minor
     FROM expenses e JOIN expense_shares s ON s.expense_id = e.id
     LEFT JOIN groups g ON g.id = e.group_id
     WHERE ${where} AND e.deleted_at IS NULL AND g.deleted_at IS NULL
     ORDER BY e.id, s.user_id`,
    ["groupId" in f ? f.groupId : f.userId],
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
