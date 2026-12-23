import type { User } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { notFound } from "../../http/errors";
import { USER_COLS } from "../shared/users";

export async function getMe(db: Db, userId: string): Promise<User> {
  const { rows } = await db.query<User>(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [userId]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function updateMe(
  db: Db,
  userId: string,
  patch: { name?: string; defaultCurrency?: string },
): Promise<User> {
  const { rows } = await db.query<User>(
    `UPDATE users SET name = coalesce($2, name), default_currency = coalesce($3, default_currency), updated_at = now()
     WHERE id = $1 AND status <> 'deleted' RETURNING ${USER_COLS}`, // an edit racing deletion can't restore the name (hunt #60)
    [userId, patch.name ?? null, patch.defaultCurrency ?? null],
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}
