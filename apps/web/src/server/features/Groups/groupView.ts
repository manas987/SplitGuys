import { groupBalances } from "@repo/core";
import type { Group, GroupDetail, GroupTotal } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { type GroupRow, memberIds, requireMember } from "../shared/access";
import { debt, loadLedger, money, recordedPayments } from "../shared/ledger";
import { publicUsers } from "../shared/users";

/** GroupDetail for a member (deleted groups readable, with no balances); otherwise 404. */
export async function groupDetail(db: Db, groupId: string, me: string): Promise<GroupDetail> {
  const g = await requireMember(db, groupId, me);
  const recordedPaymentIds = await recordedPayments(db, me, { groupId: g.id }); // before the balances (B-116)
  const [d, totals] = await Promise.all([detailOf(db, g, me), g.deletedAt ? [] : groupTotals(db, groupId, me)]);
  return { ...d, totals, recordedPaymentIds };
}

/** Totals only on the group page; lists skip the extra query. */
async function groupTotals(db: Db, groupId: string, me: string): Promise<GroupTotal[]> {
  const { rows } = await db.query<GroupTotal>(
    `SELECT e.currency_code AS "currencyCode", sum(e.amount_minor)::text AS "spentMinor", coalesce(sum(s.owed_minor), 0)::text AS "myShareMinor"
     FROM expenses e LEFT JOIN expense_shares s ON s.expense_id = e.id AND s.user_id = $2
     WHERE e.group_id = $1 AND e.deleted_at IS NULL AND NOT e.is_payment
     GROUP BY e.currency_code ORDER BY e.currency_code`,
    [groupId, me],
  );
  return rows;
}

export async function detailOf(db: Db, g: GroupRow, me: string): Promise<Omit<GroupDetail, "totals">> {
  const ids = await memberIds(db, g.id);
  const [members, ledger] = await Promise.all([publicUsers(db, ids), loadLedger(db, { groupId: g.id })]);
  const b = groupBalances(ledger, ids, g.simplifyDebts);
  const memberBalances = b.memberBalances.map((m) => ({ userId: m.userId, balances: m.balances.map(money) }));
  return {
    ...g,
    // A deleted account can only have left settled; listing it in a restored group made every app preselect someone
    // the server refuses (hunt #63). Its (zero) balances and its expenses' "Deleted user" stay.
    members: members.filter((u) => u.status !== "deleted"),
    myBalances: memberBalances.find((m) => m.userId === me)?.balances ?? [],
    memberBalances,
    originalDebts: b.originalDebts.map(debt),
    simplifiedDebts: b.simplifiedDebts.map(debt),
  };
}

export function summary(d: Omit<GroupDetail, "totals">): Group {
  const { memberBalances: _m, originalDebts: _o, simplifiedDebts: _s, ...g } = d;
  return g;
}
