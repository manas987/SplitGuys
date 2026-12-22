// A change to an expense may only move the balance of people who can still settle it: payments need both sides
// to be members (group) or friends (no group), so anything else would leave a debt nobody can ever clear.
import { type Share, expenseDebts, netOf, pairwiseDebts } from "@repo/core";
import type { Db } from "../../db/client";
import { notEligible } from "../../http/errors";
import { areFriends } from "../shared/access";

const MESSAGE = "This would change the balance of someone who has left and could no longer settle it";

export async function loadShares(c: Db, expenseId: string): Promise<Share[]> {
  const { rows } = await c.query<{ user_id: string; paid_minor: string; owed_minor: string }>(
    "SELECT user_id, paid_minor, owed_minor FROM expense_shares WHERE expense_id = $1", [expenseId]);
  return rows.map((r) => ({ userId: r.user_id, paidMinor: BigInt(r.paid_minor), owedMinor: BigInt(r.owed_minor) }));
}

const pairs = (shares: Share[]) =>
  new Map(pairwiseDebts(expenseDebts(shares, "")).map((d) => {
    const flip = d.fromUserId > d.toUserId;
    return [flip ? `${d.toUserId} ${d.fromUserId}` : `${d.fromUserId} ${d.toUserId}`, flip ? -d.amountMinor : d.amountMinor] as const;
  }));

/**
 * 422 unless everyone whose balance differs between `before` and `after` can still settle. `after` is empty
 * when the old expense leaves this ledger (delete, or moved to another group or currency).
 * Call holding the shared user locks of everyone in `before`: removals take them exclusively, so none can slip in.
 */
export async function requireSettleable(c: Db, groupId: string | null, before: Share[], after: Share[]): Promise<void> {
  if (groupId) {
    const now = netOf(after);
    const ids = [...netOf(before)].filter(([id, net]) => net !== (now.get(id) ?? 0n)).map(([id]) => id);
    const { rowCount } = await c.query(
      `SELECT 1 FROM group_members m JOIN users u ON u.id = m.user_id AND u.status <> 'deleted'
       WHERE m.group_id = $1 AND m.user_id = ANY($2::uuid[])`,
      [groupId, ids],
    );
    if (rowCount !== ids.length) throw notEligible(MESSAGE);
    return;
  }
  const now = pairs(after);
  for (const [key, amount] of pairs(before)) {
    const [a, b] = key.split(" ") as [string, string];
    if (amount !== (now.get(key) ?? 0n) && !(await areFriends(c, a, b))) throw notEligible(MESSAGE);
  }
}
