import { debtBalances } from "@repo/core";
import type { Friend, FriendDetail, PublicUser } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { withTx } from "../../db/client";
import { badRequest, conflict, notFound } from "../../http/errors";
import { FRIEND_IDS, areFriends, befriend, canSeeUser, lockActiveUsers, lockUsers, pair } from "../shared/access";
import { logActivity } from "../shared/activity";
import { money, myDebts, recordedPayments } from "../shared/ledger";
import { type Invitee, sendInvites } from "../../mail/invite";
import { PUBLIC_COLS, findOrInvite, publicUsers } from "../shared/users";

async function friendUsers(db: Db, me: string): Promise<PublicUser[]> {
  const { rows } = await db.query<PublicUser>(
    `SELECT ${PUBLIC_COLS} FROM users WHERE id IN (${FRIEND_IDS}) ORDER BY name, id`,
    [me],
  );
  return rows;
}

/** My balance with every user I share expenses with (+ = they owe me), as groups settle them. */
export async function balancesWith(db: Db, me: string) {
  return debtBalances(await myDebts(db, me), me);
}

/** `bal`: my balances when the caller already has them (one ledger load per request). */
export async function listFriends(db: Db, me: string, bal?: Awaited<ReturnType<typeof balancesWith>>): Promise<Friend[]> {
  const [users, b] = await Promise.all([friendUsers(db, me), bal ?? balancesWith(db, me)]);
  bal = b;
  return users.map((user) => ({ user, balances: (bal.get(user.id) ?? []).map(money) }));
}

export async function addFriend(db: Db, me: string, input: { userId: string } | { email: string; name?: string }): Promise<Friend> {
  const invited: Invitee[] = [];
  const user = await withTx(async (c) => {
    const u = "userId" in input ? await knownUser(c, me, input.userId) : await findOrInvite(c, input.email, input.name, invited);
    if (u.id === me) throw badRequest("You cannot add yourself as a friend");
    await lockActiveUsers(c, [u.id]); // an account deletion in flight wins (hunt #58)
    if (!(await befriend(c, me, u.id))) throw conflict("ALREADY_FRIENDS", "Already friends");
    await logActivity(c, { actorId: me, type: "friend_added", payload: { userId: u.id, name: u.name }, visibleTo: [u.id] });
    return u;
  });
  await sendInvites(db, me, invited, null);
  const bal = await balancesWith(db, me);
  const { id, name, status } = user;
  return { user: { id, name, status }, balances: (bal.get(id) ?? []).map(money) };
}

/** Someone I share a group or expense with (or already a friend), else 404. */
async function knownUser(db: Db, me: string, id: string): Promise<PublicUser> {
  const [u] = (await canSeeUser(db, me, id)) ? await publicUsers(db, [id]) : [];
  if (!u || u.status === "deleted") throw notFound();
  return u;
}

export async function getFriend(db: Db, me: string, friendId: string): Promise<FriendDetail> {
  if (!(await canSeeUser(db, me, friendId))) throw notFound();
  const [user] = await publicUsers(db, [friendId]);
  if (!user) throw notFound();
  const recordedPaymentIds = await recordedPayments(db, me, { friendId }); // before the balances (B-116)
  const debts = await myDebts(db, me);
  const of = (groupId: string | null) =>
    (debtBalances(debts.filter((d) => d.groupId === groupId), me).get(friendId) ?? []).map(money);
  const owing = [...new Set(debts.flatMap((d) => (d.groupId ? [d.groupId] : [])))].filter((g) => of(g).length);
  const { rows: shared } = await db.query<{ id: string; name: string }>(
    `SELECT g.id, g.name FROM groups g
     WHERE g.deleted_at IS NULL AND (
       (EXISTS (SELECT 1 FROM group_members WHERE group_id = g.id AND user_id = $1)
        AND EXISTS (SELECT 1 FROM group_members WHERE group_id = g.id AND user_id = $2))
       OR g.id = ANY($3::uuid[]))
     ORDER BY g.name, g.id`,
    [me, friendId, owing],
  );
  const groups: FriendDetail["groups"] = shared.map((g) => ({
    groupId: g.id,
    groupName: g.name,
    balances: of(g.id),
  }));
  const nonGroup = of(null);
  if (nonGroup.length) groups.push({ groupId: null, groupName: null, balances: nonGroup });
  return { user, isFriend: await areFriends(db, me, friendId), balances: (debtBalances(debts, me).get(friendId) ?? []).map(money), groups, recordedPaymentIds };
}

export async function removeFriend(db: Db, me: string, friendId: string): Promise<void> {
  await withTx(async (c) => {
    if (!(await areFriends(c, me, friendId))) throw notFound();
    await lockUsers(c, [me, friendId], true); // in-flight expenses between us land first, then count
    if ((await balancesWith(c, me)).get(friendId)?.length)
      throw conflict("BALANCE_NOT_ZERO", "Settle up before removing this friend");
    const { rowCount } = await c.query("DELETE FROM friendships WHERE user_low = $1 AND user_high = $2", pair(me, friendId));
    // Two removals at once: only the one that deleted the row logs it (hunt #85).
    if (rowCount) await logActivity(c, { actorId: me, type: "friend_removed", payload: { userId: friendId }, visibleTo: [friendId] });
  });
}
