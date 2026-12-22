import type { Expense } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { lockUsers } from "../shared/access";
import { loadExpenses } from "./expenseView";
import { lockEligible, logExpenseActivity, requireWritable } from "./expenseWrite";
import { loadShares, requireSettleable } from "./settleable";

/** Soft delete (works for payments too). Deleted expenses leave balances but stay listed. */
export async function deleteExpense(db: Db, me: string, id: string): Promise<void> {
  await requireWritable(db, id, me); // 404 before any lock
  await withTx(async (c) => {
    const e = await requireWritable(c, id, me, { lock: true }); // again under the row lock: a removal meanwhile wins
    if (e.deleted) return; // a replayed delete changes nothing
    const shares = await loadShares(c, id);
    const users = shares.map((s) => s.userId);
    await lockUsers(c, users);
    await requireWritable(c, id, me); // a group deleted while this waited wins
    await requireSettleable(c, e.groupId, shares, []);
    await c.query("UPDATE expenses SET deleted_at = now(), deleted_by = $2 WHERE id = $1", [id, me]);
    await logExpenseActivity(c, me, "expense_deleted", id);
  });
}

/** Re-checks eligibility: a participant who left the group/friendship meanwhile would owe again → 422. */
export async function restoreExpense(db: Db, me: string, id: string): Promise<Expense> {
  const e = await requireWritable(db, id, me);
  if (e.deleted) await withTx(async (c) => {
    await requireWritable(c, id, me, { lock: true }); // row lock first, like update: no lock-order deadlock
    const users = (await loadShares(c, id)).map((s) => s.userId);
    await lockEligible(c, me, e.groupId, users);
    const { rowCount } = await c.query(
      "UPDATE expenses SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND deleted_at IS NOT NULL",
      [id],
    );
    if (rowCount) await logExpenseActivity(c, me, "expense_restored", id);
  });
  return (await loadExpenses(db, [id], me))[0]!;
}
