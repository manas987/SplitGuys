import type { ActivityType } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { stringify } from "../../http/json";

/** visible_to is a snapshot taken now; the actor always sees their own activity. */
export async function logActivity(
  db: Db,
  a: {
    actorId: string;
    type: ActivityType;
    groupId?: string | null;
    expenseId?: string | null;
    payload?: Record<string, unknown>;
    visibleTo: string[];
  },
): Promise<void> {
  await db.query(
    `INSERT INTO activities (actor_id, type, group_id, expense_id, payload, visible_to)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::uuid[])`,
    [
      a.actorId,
      a.type,
      a.groupId ?? null,
      a.expenseId ?? null,
      stringify(a.payload ?? {}),
      [...new Set([a.actorId, ...a.visibleTo])],
    ],
  );
}
