import type { Expense } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { lockUsers } from "../shared/access";
import { loadExpenses } from "./expenseView";
import { lockEligible, logExpenseActivity, requireWritable } from "./expenseWrite";
import { loadShares, requireSettleable } from "./settleable";
import { requireOwed } from "../Payments/paymentsService";

async function lockPayment(c: Db, id: string, groupId: string | null) {
  const { rows } = await c.query<{ currency: string; amount: string; from: string; to: string }>(
    `SELECT e.currency_code AS currency, e.amount_minor::text AS amount,
       (SELECT user_id FROM expense_shares WHERE expense_id = e.id AND paid_minor > 0) AS "from",
       (SELECT user_id FROM expense_shares WHERE expense_id = e.id AND owed_minor > 0) AS "to"
     FROM expenses e WHERE e.id = $1 AND e.is_payment`,
    [id],
  );
  const p = rows[0];
  if (!p) return null;
  const scope = groupId ? `pay:${groupId}` : `pay:null:${[p.from, p.to].sort()}`;
  await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [scope]);
  return { groupId, fromUserId: p.from, toUserId: p.to, currencyCode: p.currency, amountMinor: BigInt(p.amount) };
}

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
    const shares = await loadShares(c, id);
    const payment = await lockPayment(c, id, e.groupId); // same lock order as createPayment: pay lock, then users
    await lockEligible(c, me, e.groupId, shares.map((s) => s.userId));
    // Every debt it brings back must be payable: two others on it who are no longer friends couldn't settle (hunt #94).
    await requireSettleable(c, e.groupId, shares, []);
    if (payment) await requireOwed(c, payment); // a restored payment must not pay a debt twice (hunt #3)
    const { rowCount } = await c.query(
      "UPDATE expenses SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND deleted_at IS NOT NULL",
      [id],
    );
    if (rowCount) await logExpenseActivity(c, me, "expense_restored", id);
  });
  return (await loadExpenses(db, [id], me))[0]!;
}
