import type { PublicUser, User } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { badRequest, notEligible } from "../../http/errors";

export const USER_COLS = `id, email, name, status, default_currency AS "defaultCurrency"`;
/** Other people never see an email (U-20); only /me returns your own. */
export const PUBLIC_COLS = "id, name, status";

/** PublicUsers for ids, sorted by name then id. */
export async function publicUsers(
  db: Db,
  ids: string[],
): Promise<PublicUser[]> {
  if (!ids.length) return [];
  const { rows } = await db.query<PublicUser>(
    `SELECT ${PUBLIC_COLS} FROM users WHERE id = ANY($1::uuid[]) ORDER BY name, id`,
    [[...new Set(ids)]],
  );
  return rows;
}

/** Existing user by email, or a new invited placeholder (name required then, else 400), pushed to `invited` to mail later. */
export async function findOrInvite(
  db: Db,
  email: string,
  name?: string,
  invited?: { email: string; name: string }[],
): Promise<User> {
  const found = await db.query<User>(
    `SELECT ${USER_COLS} FROM users WHERE email = $1`,
    [email],
  );
  if (found.rows[0]?.status === "deleted") throw notEligible("This account was deleted");
  if (found.rows[0]) return found.rows[0];
  if (!name) throw badRequest("Name is required to invite a new user");
  const { rows } = await db.query<User>(
    `INSERT INTO users (email, name, status) VALUES ($1, $2, 'invited') RETURNING ${USER_COLS}`,
    [email, name],
  );
  invited?.push({ email, name });
  return rows[0]!;
}
