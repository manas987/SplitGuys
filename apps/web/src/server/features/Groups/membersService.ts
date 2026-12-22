import { settleableDebts } from "@repo/core";
import type { GroupDetail } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { conflict, notEligible, notFound } from "../../http/errors";
import { areFriends, befriend, lockActiveUsers, memberIds, requireMember, requireRoom } from "../shared/access";
import { logActivity } from "../shared/activity";
import { loadLedger } from "../shared/ledger";
import { type Invitee, sendInvites } from "../../mail/invite";
import { findOrInvite } from "../shared/users";
import { groupDetail } from "./groupView";

/** By userId (must be my friend), or by email (invites if unknown and befriends the adder). */
export async function addMember(
  db: Db,
  me: string,
  groupId: string,
  input: { userId: string } | { email: string; name?: string },
): Promise<GroupDetail> {
  const invited: Invitee[] = [];
  const g = await withTx(async (c) => {
    const g = await requireMember(c, groupId, me, "group");
    if (g.deletedAt) throw notFound();
    let userId: string;
    if ("userId" in input) {
      userId = input.userId;
      if (userId !== me && !(await areFriends(c, me, userId))) throw notEligible("You can only add your friends");
    } else {
      userId = (await findOrInvite(c, input.email, input.name, invited)).id;
      await befriend(c, me, userId);
    }
    await lockActiveUsers(c, [userId]);
    await requireRoom(c, groupId);
    const { rowCount } = await c.query(
      "INSERT INTO group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [groupId, userId],
    );
    if (!rowCount) throw conflict("ALREADY_MEMBER", "Already a member of this group");
    await logActivity(c, { actorId: me, type: "member_added", groupId, payload: { userId, memberName: await nameOf(c, userId) }, visibleTo: await memberIds(c, groupId) });
    return g;
  });
  await sendInvites(db, me, invited, g.name);
  return groupDetail(db, groupId, me);
}

/** Removes a member (userId = me → leave). Blocked while they are in any settleable debt of the group. */
export async function removeMember(db: Db, me: string, groupId: string, userId: string): Promise<void> {
  await withTx((c) => removeMemberIn(c, me, groupId, userId));
}

/** removeMember inside the caller's transaction. */
export async function removeMemberIn(c: Db, me: string, groupId: string, userId: string): Promise<void> {
  // Deleted groups' expenses are outside the ledger, so the balance check below can't be trusted → 404.
  if ((await requireMember(c, groupId, me, true)).deletedAt) throw notFound();
  // In-flight expenses hold this row FOR SHARE (checkEligibility); the ledger below can't see them yet,
  // so refuse rather than remove someone about to owe. Once locked, new expenses wait and then see no row.
  const target = await c
    .query("SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2 FOR UPDATE NOWAIT", [groupId, userId])
    .catch((e: { code?: string }) => {
      if (e.code === "55P03") throw conflict("BALANCE_NOT_ZERO", "An expense involving this member is being saved; try again");
      throw e;
    });
  if (!target.rowCount) throw notFound();
  // Never wait for the user lock while holding row locks: their account deletion holds it and then needs these rows
  // (hunt #59). Busy = an expense or deletion involving them is in flight → retryable 409, like the row lock above.
  const { rows: got } = await c.query<{ ok: boolean }>("SELECT pg_try_advisory_xact_lock(hashtext('user:' || $1::text)) AS ok", [userId]);
  if (!got[0]!.ok) throw conflict("BALANCE_NOT_ZERO", "An expense involving this member is being saved; try again");
  const members = await memberIds(c, groupId);
  // Any debt they are still in (pairwise unless the group settles on nets), not just a zero net:
  // once they are gone nobody could pay it (hunt #2).
  const { rows } = await c.query<{ s: boolean }>("SELECT simplify_debts AS s FROM groups WHERE id = $1", [groupId]);
  if (settleableDebts(await loadLedger(c, { groupId }), members, rows[0]!.s).some((d) => d.fromUserId === userId || d.toUserId === userId))
    throw conflict("BALANCE_NOT_ZERO", "Settle up before leaving the group");
  await c.query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [groupId, userId]);
  // The last one out closes the group: nobody could delete it later, and its invite link would still let people in.
  if (members.length === 1)
    await c.query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL", [groupId, me]);
  // Their name in the payload: once gone, clients can't resolve them from the member list (hunt #73).
  await logActivity(c, { actorId: me, type: "member_removed", groupId, payload: { userId, memberName: await nameOf(c, userId) }, visibleTo: members });
}

const nameOf = async (c: Db, id: string) => (await c.query<{ name: string }>("SELECT name FROM users WHERE id = $1", [id])).rows[0]?.name ?? "";
