import type { Expense } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { publicUsers } from "../shared/users";

/** ISO-8601 text for a timestamptz column (a JS Date would drop microseconds). */
export const iso = (col: string) => `to_json(${col})#>>'{}'`;

type Row = Omit<Expense, "shares" | "users" | "receipt" | "myNetMinor" | "splitInput"> & {
  splitInput: Expense["splitInput"];
  receiptId: string | null;
};

/** Expenses for ids, in the given order. Callers must already have checked visibility. */
export async function loadExpenses(db: Db, ids: string[], me: string): Promise<Expense[]> {
  if (!ids.length) return [];
  const [{ rows }, shares] = await Promise.all([
    db.query<Row>(
      `SELECT e.id, e.group_id AS "groupId", e.description, e.details, e.category,
         e.amount_minor AS "amountMinor", e.currency_code AS "currencyCode", e.date::text AS date,
         e.is_payment AS "isPayment", e.split_type AS "splitType", e.split_input AS "splitInput",
         e.created_by AS "createdBy", e.updated_by AS "updatedBy", ${iso("e.created_at")} AS "createdAt",
         ${iso("e.updated_at")} AS "updatedAt", ${iso("e.deleted_at")} AS "deletedAt", e.deleted_by AS "deletedBy",
         r.id AS "receiptId",
         (SELECT count(*)::int FROM comments c WHERE c.expense_id = e.id AND c.deleted_at IS NULL) AS "commentsCount"
       FROM expenses e LEFT JOIN receipts r ON r.expense_id = e.id
       WHERE e.id = ANY($1::uuid[])`,
      [ids],
    ),
    db.query<{ expenseId: string; userId: string; paidMinor: string; owedMinor: string }>(
      `SELECT expense_id AS "expenseId", user_id AS "userId", paid_minor AS "paidMinor", owed_minor AS "owedMinor"
       FROM expense_shares WHERE expense_id = ANY($1::uuid[]) ORDER BY user_id`,
      [ids],
    ),
  ]);
  // Share holders, plus creators who aren't in the split, so "Added by" can name them.
  const users = await publicUsers(db, [...new Set([...shares.rows.map((s) => s.userId), ...rows.map((r) => r.createdBy)])]); // sorted by name
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    if (!r) return [];
    const { receiptId, ...e } = r;
    const mine = shares.rows.filter((s) => s.expenseId === id);
    const me_ = mine.find((s) => s.userId === me);
    return [{
      ...e,
      splitInput: e.isPayment ? null : e.splitInput,
      shares: mine.map(({ userId, paidMinor, owedMinor }) => ({ userId, paidMinor, owedMinor })),
      users: users.filter((u) => mine.some((s) => s.userId === u.id)),
      author: users.find((u) => u.id === e.createdBy) ?? null,
      receipt: receiptId ? { id: receiptId, url: `/api/receipts/${receiptId}` } : null,
      myNetMinor: me_ ? String(BigInt(me_.paidMinor) - BigInt(me_.owedMinor)) : "0",
    }];
  });
}
