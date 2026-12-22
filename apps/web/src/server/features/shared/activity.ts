import type { ActivityType } from "@repo/validator/responses";
import { type Db, afterCommit } from "../../db/client";
import { stringify } from "../../http/json";
import { notify } from "../../realtime/ably";

/**
 * visible_to is a snapshot taken now; the actor always sees their own activity.
 * Every logged write also pings those users' devices to refetch, only once its transaction commits.
 * ponytail: comment delete, receipts and profile edits log no activity, so they ping nobody; they show on the next refetch.
 */
export async function logActivity(
  db: Db,
  a: {
    actorId: string;
    type: ActivityType;
    groupId?: string | null;
    expenseId?: string | null;
    payload?: Record<string, unknown>;
    visibleTo: string[];
    /** Also pinged to refetch, without seeing the entry (e.g. the old group's members after a move). */
    ping?: string[];
  },
): Promise<void> {
  const users = [...new Set([a.actorId, ...a.visibleTo])];
  await db.query(
    `INSERT INTO activities (actor_id, type, group_id, expense_id, payload, visible_to)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::uuid[])`,
    [
      a.actorId,
      a.type,
      a.groupId ?? null,
      a.expenseId ?? null,
      stringify(a.payload ?? {}),
      users,
    ],
  );
  afterCommit(db, () => notify([...new Set([...users, ...(a.ping ?? [])])]));
}
