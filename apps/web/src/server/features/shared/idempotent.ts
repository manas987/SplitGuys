import type { Db } from "../../db/client";
import { conflict } from "../../http/errors";

const OWNER = { expenses: "created_by", comments: "user_id" } as const;

/**
 * Creates take an optional client-chosen id so the offline queue can retry safely.
 * True = I already created it (the caller returns it as is); someone else's id → 409.
 */
export async function alreadyCreated(db: Db, table: keyof typeof OWNER, id: string | undefined, me: string): Promise<boolean> {
  if (!id) return false;
  const { rows } = await db.query<{ owner: string | null }>(`SELECT ${OWNER[table]} AS owner FROM ${table} WHERE id = $1`, [id]);
  if (!rows[0]) return false;
  if (rows[0].owner !== me) throw conflict("ID_TAKEN", "This id is already taken");
  return true;
}

/**
 * Runs `create` once per client id: a repeat, or a concurrent send that lost the race, gets the existing id.
 * `matches` false = the repeat carries different fields than what was saved → 409, never silently dropped.
 */
export async function createOnce(
  db: Db, table: keyof typeof OWNER, id: string | undefined, me: string, create: () => Promise<string>,
  matches?: (id: string) => Promise<boolean>,
): Promise<string> {
  const existing = async () => {
    if (!(await alreadyCreated(db, table, id, me))) return false;
    if (matches && !(await matches(id!))) throw conflict("ID_TAKEN", "This was already saved with different details");
    return true;
  };
  if (await existing()) return id!;
  try {
    return await create();
  } catch (e) {
    // The other send may have committed meanwhile (PK race, or it settled the debt this one pays).
    if (await existing()) return id!;
    throw e;
  }
}
