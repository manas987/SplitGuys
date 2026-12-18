import { friendBalances } from "@repo/core";
import type { Friend, FriendDetail, PublicUser } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { withTx } from "../../db/client";
import { badRequest, conflict, notFound } from "../../http/errors";
import { areFriends, befriend, canSeeUser, lockUsers } from "../shared/access";
import { logActivity } from "../shared/activity";
import { loadLedger, money } from "../shared/ledger";
import { type Invitee, sendInvites } from "../../mail/invite";
import { PUBLIC_COLS, findOrInvite, publicUsers } from "../shared/users";

async function friendUsers(db: Db, me: string): Promise<PublicUser[]> {
  const { rows } = await db.query<PublicUser>(
    `SELECT ${PUBLIC_COLS} FROM users WHERE id IN (
       SELECT CASE WHEN user_low = $1 THEN user_high ELSE user_low END FROM friendships
       WHERE user_low = $1 OR user_high = $1)
     ORDER BY name, id`,
    [me],
  );
  return rows;
}

/** My balance with every user I share expenses with (+ = they owe me). */
export async function balancesWith(db: Db, me: string) {
  return friendBalances(await loadLedger(db, { userId: me }), me);
}

export async function listFriends(db: Db, me: string): Promise<Friend[]> {
  const [users, bal] = await Promise.all([friendUsers(db, me), balancesWith(db, me)]);
  return users.map((user) => ({ user, balances: (bal.get(user.id) ?? []).map(money) }));
}

export async function addFriend(db: Db, me: string, input: { userId: string } | { email: string; name?: string }): Promise<Friend> {
  const invited: Invitee[] = [];
  const user = await withTx(async (c) => {
    const u = "userId" in input ? await knownUser(c, me, input.userId) : await findOrInvite(c, input.email, input.name, invited);
    if (u.id === me) throw badRequest("You cannot add yourself as a friend");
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
  const ledger = await loadLedger(db, { userId: me });
  const of = (groupId: string | null) =>
    (friendBalances(ledger.filter((e) => e.groupId === groupId), me).get(friendId) ?? []).map(money);
  const owing = [...new Set(ledger.flatMap((e) => (e.groupId ? [e.groupId] : [])))].filter((g) => of(g).length);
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
  return { user, balances: (friendBalances(ledger, me).get(friendId) ?? []).map(money), groups };
}

export async function removeFriend(db: Db, me: string, friendId: string): Promise<void> {
  await withTx(async (c) => {
    if (!(await areFriends(c, me, friendId))) throw notFound();
    await lockUsers(c, [me, friendId], true); // in-flight expenses between us land first, then count
    if ((await balancesWith(c, me)).get(friendId)?.length)
      throw conflict("BALANCE_NOT_ZERO", "Settle up before removing this friend");
    const [lo, hi] = me < friendId ? [me, friendId] : [friendId, me];
    await c.query("DELETE FROM friendships WHERE user_low = $1 AND user_high = $2", [lo, hi]);
    await logActivity(c, { actorId: me, type: "friend_removed", payload: { userId: friendId }, visibleTo: [friendId] });
  });
}
