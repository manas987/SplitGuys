import type { Group, GroupDetail } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { netByCurrency } from "@repo/core";
import { conflict, notEligible, notFound } from "../../http/errors";
import { GROUP_COLS, type GroupRow, friendsAmong, lockActiveUsers, lockUsers, memberIds, requireMember } from "../shared/access";
import { loadLedger } from "../shared/ledger";
import { logActivity } from "../shared/activity";
import { detailOf, groupDetail, summary } from "./groupView";

export { groupDetail } from "./groupView";
export { addMember, removeMember } from "./membersService";

type GroupType = GroupRow["type"];

export async function listGroups(db: Db, me: string): Promise<Group[]> {
  // ponytail: one detail query set per group; batch if users have hundreds of groups.
  const { rows } = await db.query<GroupRow>(
    `SELECT ${GROUP_COLS} FROM groups g JOIN group_members m ON m.group_id = g.id AND m.user_id = $1
     WHERE g.deleted_at IS NULL ORDER BY g.name, g.id`,
    [me],
  );
  return Promise.all(rows.map(async (g) => summary(await detailOf(db, g, me))));
}

export async function createGroup(
  db: Db,
  me: string,
  input: { id?: string; name: string; type: GroupType; defaultCurrency?: string; memberIds: string[] },
): Promise<GroupDetail> {
  const others = [...new Set(input.memberIds)].filter((id) => id !== me);
  const id = await withTx(async (c) => {
    if (input.id) {
      // A replay of my own create returns it; an id someone else used is refused (never reveals their group).
      const { rows } = await c.query<{ by: string }>("SELECT created_by AS by FROM groups WHERE id = $1", [input.id]);
      if (rows[0]) {
        if (rows[0].by !== me) throw conflict("ID_TAKEN", "That id is taken");
        return input.id;
      }
    }
    // In the tx, after their locks: a friend removed or an account deleted meanwhile wins (hunt #58).
    await lockActiveUsers(c, others);
    const friends = await friendsAmong(c, me, others);
    if (others.some((id) => !friends.has(id))) throw notEligible("Group members must be your friends");
    const { rows } = await c.query<{ id: string }>(
      `INSERT INTO groups (id, name, type, default_currency, created_by)
       VALUES (coalesce($5::uuid, gen_random_uuid()), $1, $2, coalesce($3, (SELECT default_currency FROM users WHERE id = $4)), $4) RETURNING id`,
      [input.name, input.type, input.defaultCurrency ?? null, me, input.id ?? null],
    );
    const gid = rows[0]!.id;
    await c.query(
      "INSERT INTO group_members (group_id, user_id) SELECT $1, unnest($2::uuid[])",
      [gid, [me, ...others]],
    );
    await logActivity(c, { actorId: me, type: "group_created", groupId: gid, payload: { name: input.name }, visibleTo: [me, ...others] });
    return gid;
  });
  return groupDetail(db, id, me);
}

export async function updateGroup(
  db: Db,
  me: string,
  groupId: string,
  patch: { name?: string; type?: GroupType; simplifyDebts?: boolean; defaultCurrency?: string },
): Promise<GroupDetail> {
  await withTx(async (c) => {
    if ((await requireMember(c, groupId, me, "group")).deletedAt) throw notFound();
    if (Object.values(patch).every((v) => v === undefined)) return; // nothing to change: no write, no activity
    await c.query(
      `UPDATE groups SET name = coalesce($2, name), type = coalesce($3, type),
         simplify_debts = coalesce($4, simplify_debts), default_currency = coalesce($5, default_currency), updated_at = now()
       WHERE id = $1`,
      [groupId, patch.name ?? null, patch.type ?? null, patch.simplifyDebts ?? null, patch.defaultCurrency ?? null],
    );
    await logActivity(c, { actorId: me, type: "group_updated", groupId, payload: { changes: patch }, visibleTo: await memberIds(c, groupId) });
  });
  return groupDetail(db, groupId, me);
}

async function setDeleted(db: Db, me: string, groupId: string, deleted: boolean): Promise<void> {
  await withTx(async (c) => {
    const g = await requireMember(c, groupId, me, true);
    if (deleted) {
      // A deleted group's expenses leave every balance, so only a fully settled group may go.
      await lockUsers(c, await memberIds(c, groupId), true);
      if (netByCurrency(await loadLedger(c, { groupId })).size)
        throw conflict("BALANCE_NOT_ZERO", "Everyone must be settled up before deleting this group");
    }
    const { rowCount } = deleted
      ? await c.query("UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL", [groupId, me])
      : await c.query("UPDATE groups SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND deleted_at IS NOT NULL", [groupId]);
    if (!rowCount) return; // already in that state: nothing to log or ping
    await logActivity(c, {
      actorId: me,
      type: deleted ? "group_deleted" : "group_restored",
      groupId,
      payload: { name: g.name },
      visibleTo: await memberIds(c, groupId),
    });
  });
}

export const deleteGroup = (db: Db, me: string, groupId: string) => setDeleted(db, me, groupId, true);

export async function restoreGroup(db: Db, me: string, groupId: string): Promise<GroupDetail> {
  await setDeleted(db, me, groupId, false);
  return groupDetail(db, groupId, me);
}
