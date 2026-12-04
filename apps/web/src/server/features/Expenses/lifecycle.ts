import type { Expense } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { loadExpenses } from "./expenseView";
import { logExpenseActivity, requireVisible } from "./expenseWrite";

/** Soft delete (works for payments too). Deleted expenses leave balances but stay listed. */
export async function deleteExpense(db: Db, me: string, id: string): Promise<void> {
  await requireVisible(db, id, me);
  await withTx(async (c) => {
    const { rowCount } = await c.query(
      "UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL",
      [id, me],
    );
    if (rowCount) await logExpenseActivity(c, me, "expense_deleted", id);
  });
}

export async function restoreExpense(db: Db, me: string, id: string): Promise<Expense> {
  await requireVisible(db, id, me);
  await withTx(async (c) => {
    const { rowCount } = await c.query(
      "UPDATE expenses SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND deleted_at IS NOT NULL",
      [id],
    );
    if (rowCount) await logExpenseActivity(c, me, "expense_restored", id);
  });
  return (await loadExpenses(db, [id], me))[0]!;
}
