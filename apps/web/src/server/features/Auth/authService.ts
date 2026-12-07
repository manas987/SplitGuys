import type { User } from "@repo/validator/responses";
import type { Db } from "../../db/client";
import { HttpError, conflict } from "../../http/errors";
import { DUMMY_HASH, hashPassword, verifyPassword } from "../../security/password";
import { hashToken, newSessionToken } from "../../security/session";
import { USER_COLS } from "../shared/users";

type Creds = { email: string; password: string };
type Session = { user: User; token: string };

export const invalidCredentials = () =>
  new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");

/** Test seam: runs between password verification and session creation. */
export const authHooks = { afterVerify: async () => {} };

/**
 * Inserts the session only while the user is active and (when given) the password hash is still the one
 * verified: a login racing a password reset gets no session (0 rows → INVALID_CREDENTIALS).
 */
async function createSession(db: Db, user: User, verifiedHash?: string): Promise<Session> {
  const { token, hash } = newSessionToken();
  const { rowCount } = await db.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     SELECT decode($1, 'hex'), id, now() + interval '30 days' FROM users
     WHERE id = $2 AND status = 'active' AND ($3::text IS NULL OR password_hash = $3)`,
    [hash, user.id, verifiedHash ?? null],
  );
  if (!rowCount) throw invalidCredentials();
  return { user, token };
}

/** New user, or claims an invited placeholder with that email (balances carry over). */
// ponytail: no email verification, so whoever signs up first inherits the placeholder; add verification before public deploy.
export async function signup(db: Db, input: Creds & { name: string }): Promise<Session> {
  const hash = await hashPassword(input.password);
  const { rows } = await db.query<User>(
    `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash,
       status = 'active', updated_at = now()
     WHERE users.status = 'invited'
     RETURNING ${USER_COLS}`,
    [input.email, input.name, hash],
  );
  if (!rows[0]) throw conflict("EMAIL_TAKEN", "Email already registered");
  return createSession(db, rows[0]);
}

/** Always one scrypt: unknown and invited users verify against DUMMY_HASH (no timing oracle). */
export async function login(db: Db, input: Creds): Promise<Session> {
  const { rows } = await db.query<User & { hash: string | null }>(
    `SELECT ${USER_COLS}, password_hash AS hash FROM users WHERE email = $1`,
    [input.email],
  );
  const row = rows[0];
  const ok = await verifyPassword(row?.hash ?? DUMMY_HASH, input.password);
  if (!row || !row.hash || !ok) throw invalidCredentials();
  await authHooks.afterVerify();
  // ponytail: expired rows are deleted lazily on login; add a cron if the table grows
  await db.query("DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()", [row.id]);
  const { hash, ...user } = row;
  return createSession(db, user, hash);
}

export async function logout(db: Db, token: string): Promise<void> {
  await db.query("DELETE FROM sessions WHERE token_hash = decode($1, 'hex')", [hashToken(token)]);
}
