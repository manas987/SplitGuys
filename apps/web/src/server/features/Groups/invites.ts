// Join a group by link: any member can share /join/<code>; anyone signed in who opens it can join.
// The code is a random uuid (122 bits), so it can't be guessed; "Reset link" swaps it, killing old links.
import type { GroupInvite, InvitePreview } from "@repo/validator/responses";
import { type Db, withTx } from "../../db/client";
import { env } from "../../env";
import { notFound } from "../../http/errors";
import { lockActiveUsers, memberIds, requireMember, requireRoom } from "../shared/access";
import { logActivity } from "../shared/activity";

const link = (code: string): GroupInvite => ({ code, url: `${env().APP_ORIGIN}/join/${code}` });

/** The group's link, created on first ask (reset = always a fresh code). Members only; not for deleted groups. */
export async function inviteLink(db: Db, me: string, groupId: string, reset = false): Promise<GroupInvite> {
  if ((await requireMember(db, groupId, me)).deletedAt) throw notFound();
  const { rows } = await db.query<{ code: string }>(
    `UPDATE groups SET invite_code = ${reset ? "gen_random_uuid()" : "COALESCE(invite_code, gen_random_uuid())"}
      WHERE id = $1 AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2)
      RETURNING invite_code AS code`, // in the same statement: a delete or removal meanwhile wins (hunt #66)
    [groupId, me],
  );
  if (!rows[0]) throw notFound();
  return link(rows[0].code);
}

/** What the join page shows before you join. 404 for unknown, reset or deleted. */
export async function previewInvite(db: Db, me: string, code: string): Promise<InvitePreview> {
  const { rows } = await db.query<InvitePreview>(
    `SELECT g.id AS "groupId", g.name, count(m.user_id)::int AS "memberCount", bool_or(m.user_id = $2) AS "isMember"
       FROM groups g LEFT JOIN group_members m ON m.group_id = g.id
      WHERE g.invite_code = $1 AND g.deleted_at IS NULL GROUP BY g.id`,
    [code, me],
  );
  if (!rows[0]) throw notFound();
  return { ...rows[0], isMember: !!rows[0].isMember };
}

/** Join (idempotent: already a member just returns the group). */
export async function joinByInvite(db: Db, me: string, code: string): Promise<{ groupId: string }> {
  return withTx(async (c) => {
    const { rows } = await c.query<{ id: string }>("SELECT id FROM groups WHERE invite_code = $1 AND deleted_at IS NULL FOR SHARE", [code]);
    const groupId = rows[0]?.id;
    if (!groupId) throw notFound();
    const { rowCount: already } = await c.query("SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2", [groupId, me]);
    if (already) return { groupId };
    await lockActiveUsers(c, [me]); // a join racing my own account deletion must not re-add the deleted account
    await requireRoom(c, groupId);
    const { rowCount } = await c.query("INSERT INTO group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [groupId, me]);
    if (rowCount) await logActivity(c, { actorId: me, type: "member_added", groupId, payload: { userId: me, via: "link" }, visibleTo: await memberIds(c, groupId) });
    return { groupId };
  });
}
