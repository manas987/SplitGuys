import { groupBalances } from "@repo/core";
import type { Group, GroupDetail } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { type GroupRow, memberIds, requireMember } from "../shared/access";
import { debt, loadLedger, money } from "../shared/ledger";
import { publicUsers } from "../shared/users";

/** GroupDetail for a member (deleted groups readable, with no balances); otherwise 404. */
export async function groupDetail(db: Db, groupId: string, me: string): Promise<GroupDetail> {
  return detailOf(db, await requireMember(db, groupId, me), me);
}

export async function detailOf(db: Db, g: GroupRow, me: string): Promise<GroupDetail> {
  const ids = await memberIds(db, g.id);
  const [members, ledger] = await Promise.all([publicUsers(db, ids), loadLedger(db, { groupId: g.id })]);
  const b = groupBalances(ledger, ids, g.simplifyDebts);
  const memberBalances = b.memberBalances.map((m) => ({ userId: m.userId, balances: m.balances.map(money) }));
  return {
    ...g,
    members,
    myBalances: memberBalances.find((m) => m.userId === me)?.balances ?? [],
    memberBalances,
    originalDebts: b.originalDebts.map(debt),
    simplifiedDebts: b.simplifiedDebts.map(debt),
  };
}

export function summary(d: GroupDetail): Group {
  const { memberBalances: _m, originalDebts: _o, simplifiedDebts: _s, ...g } = d;
  return g;
}
