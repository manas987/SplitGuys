import type { User } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { hashToken, newSessionToken } from "../../security/session";

/** New 30-day session (only the token's SHA-256 is stored). */
export async function createSession(db: Db, user: User): Promise<{ user: User; token: string }> {
  const { token, hash } = newSessionToken();
  // ponytail: expired rows are deleted lazily at sign-in; add a cron if the table grows
  await db.query("DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()", [user.id]);
  await db.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (decode($1, 'hex'), $2, now() + interval '30 days')",
    [hash, user.id],
  );
  return { user, token };
}

export async function logout(db: Db, token: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE token_hash = decode($1, 'hex')", [hashToken(token)]);
}
