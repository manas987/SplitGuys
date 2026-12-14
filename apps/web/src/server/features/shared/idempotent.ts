import type { Db } from "../../db/client";
import { conflict } from "../../http/errors";

const OWNER = { expenses: "created_by", comments: "user_id" } as const;

/**
 * Creates take an optional client-chosen id so the offline queue can retry safely.
 * True = I already created it (the caller returns it as is); someone else's id → 409.
 * ponytail: two concurrent sends of the same id can still hit the PK (500); the queue sends serially, so it doesn't.
 */
export async function alreadyCreated(db: Db, table: keyof typeof OWNER, id: string | undefined, me: string): Promise<boolean> {
  if (!id) return false;
  const { rows } = await db.query<{ owner: string | null }>(`SELECT ${OWNER[table]} AS owner FROM ${table} WHERE id = $1`, [id]);
  if (!rows[0]) return false;
  if (rows[0].owner !== me) throw conflict("ID_TAKEN", "This id is already taken");
  return true;
}
